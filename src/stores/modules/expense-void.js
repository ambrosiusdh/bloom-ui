import { create } from 'zustand';
import {
    createJSONStorage,
    persist
} from 'zustand/middleware';

import cashSessionApi from '@api/cash-session.js';
import { API_DOMAIN_ERROR_CODE } from '@api/error-contract.js';
import expenseApi, { EXPENSE_TIMEOUT_MS } from '@api/expense.js';
import useAuthStore from '@stores/modules/auth.js';
import useCashSessionStore from '@stores/modules/cash-session.js';
import {
    canVoidExpense,
    validExpenseVoidRecord,
    validateExpenseVoidReason
} from '@utils/expense-utils.js';

const STORAGE_KEY = 'bloom-expense-void-v1';

const initial = {
    ownerAccountId: null,
    open: false,
    record: null,
    reason: '',
    attempt: null,
    pending: false,
    outcome: 'idle',
    notice: '',
    session: null,
    refreshError: false,
    historyRevision: 0
};

const storage = {
    getItem: key => {
        try {
            return sessionStorage.getItem(key);
        } catch {
            return null;
        }
    },
    setItem: (key, value) => {
        try {
            sessionStorage.setItem(key, value);
        } catch {
            /* Checked before posting. */
        }
    },
    removeItem: key => {
        try {
            sessionStorage.removeItem(key);
        } catch {
            /* Keep in memory. */
        }
    }
};

const currentAccountId = () => {
    const auth = useAuthStore.getState();
    return auth.authStatus === 'authenticated' ? auth.currentUser?.accountId : null;
};

export const canUseExpenseVoid = state => !!currentAccountId()
    && state.ownerAccountId === currentAccountId();

// Replays target one immutable expense ID. Never invent a key or replace the confirmed reason.
const useExpenseVoidStore = create(persist((set, get) => {
    const refresh = async (afterPost = false) => {
        const original = get().record;
        const ownerAccountId = get().ownerAccountId;
        const stillCurrent = () => canUseExpenseVoid(get()) && get().ownerAccountId === ownerAccountId
            && get().record?.id === original.id;
        let expenseReadFailed = false;

        try {
            const { data: response } = await expenseApi.getExpense(original.id);
            if (!stillCurrent()) {
                return;
            }
            const record = response?.data;
            if (!validExpenseVoidRecord(record, original)) {
                throw new Error('Invalid expense result');
            }

            // An ordinary verification does not invalidate history or replace its trigger.
            const historyChanged = record.voided !== original.voided
                || record.canVoid !== original.canVoid
                || record.voidBlockReason !== original.voidBlockReason;

            set({
                record,
                outcome: record.voided
                    ? 'confirmed'
                    : get().attempt
                        ? 'uncertain'
                        : get().outcome === 'rejected'
                            ? 'rejected'
                            : 'ready',
                ...(record.voided ? { attempt: null } : {}),
                historyRevision: get().historyRevision + (historyChanged ? 1 : 0)
            });
        } catch {
            if (!stillCurrent()) return;

            expenseReadFailed = true;
            set({
                outcome: get().outcome === 'confirmed' ? 'confirmed' : get().attempt ? 'uncertain' : 'readError'
            });
        }

        if (!stillCurrent()) return;
        if (!(afterPost || get().record.voided || get().attempt)) {
            set({
                session: null,
                refreshError: expenseReadFailed
            });
            return;
        }

        const sessionId = original.cashSessionId;
        const requestOptions = { timeout: EXPENSE_TIMEOUT_MS };
        const readSessionImpact = async () => {
            const { data: response } = await cashSessionApi.getSessionDetails(sessionId, requestOptions);
            const session = response?.data;
            if (session?.id !== sessionId || !['OPEN', 'CLOSED'].includes(session.status)) {
                throw new Error('Invalid cash session response');
            }

            let expectedClosingCash = session.expectedClosingCash;
            if (session.status === 'OPEN' && expectedClosingCash == null) {
                if (!stillCurrent()) return;

                const { data: reconciliation } = await cashSessionApi.getExpectedCash(sessionId, requestOptions);
                if (reconciliation?.data?.sessionId !== sessionId) {
                    throw new Error('Invalid cash reconciliation response');
                }

                expectedClosingCash = reconciliation.data.expectedClosingCash;
            }

            if (expectedClosingCash == null) throw new Error('Missing expected cash');

            return {
                ...session,
                expectedClosingCash
            };
        };
        const [impact, current] = await Promise.allSettled([
            readSessionImpact(),
            useCashSessionStore.getState().getCurrentSession(requestOptions)
        ]);
        if (stillCurrent()) {
            set({
                session: impact.status === 'fulfilled' ? impact.value : null,
                refreshError: expenseReadFailed || impact.status === 'rejected' || current.status === 'rejected'
            });
        }
    };

    return {
        ...initial,
        begin: async record => {
            if (!currentAccountId() || get().pending || get().attempt
                || (get().record && get().outcome === 'confirmed')) {
                return;
            }

            set({
                ...initial,
                historyRevision: get().historyRevision,
                ownerAccountId: currentAccountId(),
                record,
                open: true,
                pending: true,
                outcome: 'loading'
            });

            await refresh();
            set({ pending: false });
        },

        resume: () => {
            if (canUseExpenseVoid(get())) {
                set({ open: true });
            }
        },

        close: () => {
            if (!canUseExpenseVoid(get()) || get().pending) {
                return;
            }
            set({ open: false });
        },

        dismiss: () => {
            if (canUseExpenseVoid(get()) && !get().pending && !get().open && !get().attempt) {
                set({
                    ...initial,
                    historyRevision: get().historyRevision
                });
            }
        },

        edit: reason => {
            if (canUseExpenseVoid(get()) && !get().pending && !get().attempt
                && ['ready', 'rejected'].includes(get().outcome)) {
                set({
                    reason,
                    notice: ''
                });
            }
        },

        refresh: async () => {
            if (!canUseExpenseVoid(get()) || !get().record || get().pending) {
                return;
            }
            set({ pending: true });
            await refresh();
            set({ pending: false });
        },

        submit: async () => {
            const state = get();
            if (!canUseExpenseVoid(state) || state.pending || state.record?.voided
                || (!state.attempt && (!['ready', 'rejected'].includes(state.outcome)
                    || !canVoidExpense(state.record)))
                || validateExpenseVoidReason(state.attempt || state.reason)) {
                return;
            }

            const attempt = state.attempt || state.reason.trim();

            try {
                sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                    version: 0,
                    state: {
                        ownerAccountId: state.ownerAccountId,
                        record: state.record,
                        reason: attempt,
                        attempt,
                        open: true,
                        outcome: 'uncertain'
                    }
                }));
            } catch {
                set({ outcome: 'storageError' });
                return;
            }

            set({
                pending: true,
                attempt,
                reason: attempt,
                outcome: 'sending'
            });

            try {
                const { data: response } = await expenseApi.voidExpense(state.record.id, { reason: attempt });
                if (get().ownerAccountId !== state.ownerAccountId
                    || get().record?.id !== state.record.id) {
                    set({ outcome: 'uncertain' });
                } else if (!validExpenseVoidRecord(response?.data, state.record) || !response.data.voided) {
                    throw new Error('Unconfirmed void');
                } else {
                    set({
                        record: response.data,
                        attempt: null,
                        outcome: 'confirmed',
                        notice: '',
                        historyRevision: get().historyRevision + 1
                    });
                }
            } catch (error) {
                const rejected = !state.attempt && ([400, 401, 403, 404, 422].includes(error.status)
                    || error.domainCode === API_DOMAIN_ERROR_CODE.CASH_SESSION_CONFLICT);
                set({
                    attempt: rejected ? null : attempt,
                    outcome: rejected ? 'rejected' : 'uncertain',
                    notice: error.domainCode === API_DOMAIN_ERROR_CODE.CASH_SESSION_CONFLICT ? 'Sesi kas berubah atau sudah ditutup. Periksa hasil terbaru.'
                        : rejected ? 'Permintaan ditolak. Periksa data dan alasan sebelum mencoba lagi.'
                            : 'Hasil permintaan belum pasti atau data berubah. Periksa hasil sebelum memulihkan pembatalan yang sama.'
                });
                // Refresh before offering another confirmation; a failed replay never disproves the first request.
            }

            if (canUseExpenseVoid(get())) {
                await refresh(true);
            }
            set({ pending: false });
        }
    };
}, {
    name: STORAGE_KEY,
    storage: createJSONStorage(() => storage),
    partialize: ({ ownerAccountId, record, reason, attempt, outcome }) => ({
        ownerAccountId,
        record,
        reason,
        attempt,
        open: !!record,
        outcome: attempt ? 'uncertain' : outcome === 'confirmed' ? outcome : 'readError'
    })
}));

export default useExpenseVoidStore;
