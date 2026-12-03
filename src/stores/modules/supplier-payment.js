import { create } from 'zustand';
import {
    createJSONStorage,
    persist
} from 'zustand/middleware';

import { API_DOMAIN_ERROR_CODE } from '@api/error-contract.js';
import goodsReceiptApi from '@api/goods-receipt.js';
import supplierPaymentApi, { SUPPLIER_PAYMENT_TIMEOUT_MS } from '@api/supplier-payment.js';
import useAuthStore from '@stores/modules/auth.js';
import useCashSessionStore from '@stores/modules/cash-session.js';
import useGoodsReceiptStore from '@stores/modules/goods-receipt.js';
import { getPaymentAmountError, validatePayment } from '@utils/supplier-payment-utils.js';

const STORAGE_KEY = 'bloom-supplier-payment-v1';
const createSupplierPaymentState = (code, ownerAccountId = null) => ({
    code,
    ownerAccountId,
    draft: { amount: '', paymentMethod: 'BANK_TRANSFER', reference: '', note: '' },
    attempt: null,
    result: null,
    outcome: 'editing',
    error: '',
    pending: false,
    checkingCashSession: false,
    refreshStatus: 'idle'
});

const currentAccountId = () => {
    const auth = useAuthStore.getState();
    return auth.authStatus === 'authenticated' ? auth.currentUser?.accountId : null;
};
export const canUsePayment = (state, accountId = currentAccountId()) =>
    !!accountId && state.ownerAccountId === accountId;
export const isPaymentLocked = state => state.pending || state.checkingCashSession || !!state.attempt || !!state.result
    || ['loading', 'error'].includes(state.refreshStatus);
const isFreshPaymentState = state => !state.ownerAccountId
    && !state.code
    && !state.attempt
    && !state.result
    && state.outcome === 'editing'
    && !state.draft.amount
    && state.draft.paymentMethod === 'BANK_TRANSFER'
    && !state.draft.reference
    && !state.draft.note;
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
        } catch { /* Submit checks durability. */
        }
    },
    removeItem: key => {
        try {
            sessionStorage.removeItem(key);
        } catch { /* Retain in memory. */
        }
    }
};

// One unresolved payment per tab, including across navigation and authentication redirects.
const useSupplierPaymentStore = create(persist((set, get) => ({
    ...createSupplierPaymentState(''),
    select: code => {
        const accountId = currentAccountId();
        if (!accountId || isPaymentLocked(get())) {
            return;
        }
        if (canUsePayment(get(), accountId) && get().code !== code) {
            set(createSupplierPaymentState(code, accountId));
        } else if (isFreshPaymentState(get())) {
            set(createSupplierPaymentState(code, accountId));
        }
    },

    edit: draft => {
        if (canUsePayment(get()) && !isPaymentLocked(get())) {
            set({
                draft,
                error: '',
                outcome: get().outcome === 'amountRejected' ? 'editing' : get().outcome
            });
        }
    },

    next: (code = get().code) => {
        const state = get();
        if (canUsePayment(state) && state.result && !state.attempt && !state.pending && !state.checkingCashSession
            && state.refreshStatus !== 'loading' && code && (code !== state.code || state.refreshStatus === 'ready')) {
            set(createSupplierPaymentState(code, state.ownerAccountId));
        }
    },

    refresh: async () => {
        const { code, ownerAccountId } = get();
        if (!canUsePayment(get()) || get().refreshStatus === 'loading') {
            return;
        }
        set({ refreshStatus: 'loading' });
        try {
            const { data: response } = await goodsReceiptApi.getGoodsReceiptDetails(code, { timeout: SUPPLIER_PAYMENT_TIMEOUT_MS });
            const receipt = response?.data;
            if (receipt?.code !== code || !receipt.status || !receipt.paymentStatus
                || ['totalAmount', 'paidAmount', 'outstandingAmount'].some(field => receipt[field] == null)) {
                throw new Error('Incomplete receipt response');
            }
            if (get().code !== code || get().ownerAccountId !== ownerAccountId) {
                return;
            }
            if (!canUsePayment(get())) {
                set({ refreshStatus: 'idle' });
                return;
            }
            if (useGoodsReceiptStore.getState().goodsReceiptDetails?.code === code) {
                useGoodsReceiptStore.setState({ goodsReceiptDetails: receipt });
            }
            set({ refreshStatus: 'ready' });
        } catch {
            if (get().code === code && get().ownerAccountId === ownerAccountId) {
                set({ refreshStatus: canUsePayment(get()) ? 'error' : 'idle' });
            }
        }
    },

    submit: async confirmation => {
        if (!canUsePayment(get()) || get().pending || get().checkingCashSession || get().result
            || get().outcome === 'keyConflict') {
            return;
        }
        const replay = !!get().attempt;
        const { code, ownerAccountId } = get();
        if (!replay) {
            if (isPaymentLocked(get()) || confirmation?.code !== code
                || confirmation?.ownerAccountId !== ownerAccountId) {
                return;
            }
            const error = validatePayment(confirmation.request);
            if (error) {
                set({ error });
                return;
            }
            if (confirmation.request.paymentMethod === 'CASH' && !confirmation.expectedCashSessionId) {
                set({ outcome: 'sessionConflict' });
                return;
            }
        }
        const attempt = get().attempt || {
            code,
            ownerAccountId,
            key: `payment-${ crypto.randomUUID() }`,
            request: { ...confirmation.request },
            expectedCashSessionId: confirmation.expectedCashSessionId || null
        };
        if (attempt.request.paymentMethod === 'CASH') {
            if (!attempt.expectedCashSessionId) {
                set({ outcome: replay ? 'cashRecoveryBlocked' : 'sessionConflict' });
                return;
            }

            set({
                checkingCashSession: true,
                outcome: 'checkingSession',
                error: ''
            });

            try {
                const session = await useCashSessionStore.getState().getCurrentSession({ timeout: SUPPLIER_PAYMENT_TIMEOUT_MS });
                if (session?.status !== 'OPEN' || session.id !== attempt.expectedCashSessionId) {
                    set({
                        checkingCashSession: false,
                        outcome: replay ? 'cashRecoveryBlocked' : 'sessionConflict'
                    });
                    return;
                }
            } catch {
                set({
                    checkingCashSession: false,
                    outcome: replay ? 'cashRecoveryBlocked' : 'sessionConflict'
                });
                return;
            }

            set({ checkingCashSession: false });
        }
        if (!canUsePayment(get()) || get().code !== code || get().ownerAccountId !== ownerAccountId) {
            return;
        }
        const draft = replay ? get().draft : confirmation.draft ?? get().draft;
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                version: 0,
                state: {
                    code,
                    ownerAccountId,
                    draft,
                    attempt,
                    result: null,
                    outcome: 'uncertain'
                }
            }));
        } catch {
            set({ outcome: 'storageUnavailable' });
            return;
        }
        set({ draft, attempt, pending: true, outcome: 'pending', error: '' });
        try {
            const { data: response } = await supplierPaymentApi.createSupplierPayment(attempt.code, attempt.request, attempt.key);
            if (get().ownerAccountId !== ownerAccountId || get().code !== code) {
                set({ outcome: 'uncertain' });
                return;
            }
            const result = response?.data;
            if (!result?.id || result.receiptCode !== attempt.code || result.idempotencyKey !== attempt.key
                || result.amount == null || result.paymentMethod !== attempt.request.paymentMethod
                || typeof result.voided !== 'boolean'
                || (result.paymentMethod === 'CASH'
                    && result.cashSessionId !== attempt.expectedCashSessionId)) {
                throw new Error('Incomplete payment response');
            }
            set({ result, attempt: null, outcome: 'success', refreshStatus: 'idle' });
            await get().refresh();
        } catch (error) {
            const keyConflict = error.domainCode === API_DOMAIN_ERROR_CODE.SUPPLIER_PAYMENT_IDEMPOTENCY_CONFLICT;
            const sessionConflict = error.domainCode === API_DOMAIN_ERROR_CODE.CASH_SESSION_CONFLICT;
            const rejected = !replay && !keyConflict && [400, 401, 403, 404, 409, 422].includes(error.status);
            const amountError = rejected ? getPaymentAmountError(error, 'amount') : '';
            set({
                attempt: rejected ? null : attempt,
                error: amountError,
                outcome: keyConflict ? 'keyConflict' : !rejected ? 'uncertain'
                    : sessionConflict ? 'sessionConflict'
                        : amountError ? 'amountRejected'
                        : error.status === 409 ? 'conflict'
                            : error.validationErrors?.some(({ field }) => field === 'paidAt') ? 'clockInvalid' : 'rejected'
            });
            if (sessionConflict && canUsePayment(get())) {
                await useCashSessionStore.getState().getCurrentSession({ timeout: SUPPLIER_PAYMENT_TIMEOUT_MS }).catch(() => {
                });
            }
            if (rejected) {
                await get().refresh();
            }
        } finally {
            set({ pending: false });
        }
        if (attempt.request.paymentMethod === 'CASH' && get().result && canUsePayment(get())) {
            await useCashSessionStore.getState().getCurrentSession({ timeout: SUPPLIER_PAYMENT_TIMEOUT_MS }).catch(() => {
            });
        }
    }
}), {
    name: STORAGE_KEY,
    storage: createJSONStorage(() => storage),
    partialize: ({ code, ownerAccountId, draft, attempt, result, outcome, error }) => ({
        code,
        ownerAccountId,
        draft,
        attempt,
        result,
        ...(outcome === 'amountRejected' ? { error } : {}),
        outcome: attempt && outcome !== 'keyConflict' ? 'uncertain' : outcome
    })
}));

export default useSupplierPaymentStore;
