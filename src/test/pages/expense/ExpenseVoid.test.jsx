import { Route, Routes } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import cashApi from '@api/cash-session.js';
import expenseApi from '@api/expense.js';
import ExpenseCreate from '@pages/expense/ExpenseCreate.jsx';
import ExpenseHistory from '@pages/expense/ExpenseHistory.jsx';
import authStore from '@stores/modules/auth.js';
import cashStore from '@stores/modules/cash-session.js';
import store from '@stores/modules/expense-void.js';
import expenseStore from '@stores/modules/expense.js';
import { canVoidExpense, validExpenseVoidRecord, validateExpenseVoidReason } from '@utils/expense-utils.js';
import { act, render, screen, waitFor, within } from '@/test/render.jsx';

vi.mock('@api/expense.js', () => ({
    default: {
        createExpense: vi.fn(),
        getExpenseList: vi.fn(),
        getExpense: vi.fn(),
        voidExpense: vi.fn()
    },
    EXPENSE_TIMEOUT_MS: 15000
}));
vi.mock('@api/cash-session.js', () => ({
    default: {
        getExpectedCash: vi.fn(),
        getSessionDetails: vi.fn(),
        getCurrentSession: vi.fn()
    }
}));

const response = data => ({ data: { data } });

const row = {
    id: 29,
    amount: '12.1250',
    category: 'CHARITY',
    operationalExpense: true,
    description: 'Asli',
    cashSessionId: 15,
    createdAt: '2026-09-11T02:00:00Z',
    createdBy: 'cashier',
    voided: false,
    canVoid: true,
    voidBlockReason: null
};

const voided = {
    ...row,
    voided: true,
    canVoid: false,
    voidBlockReason: 'ALREADY_VOIDED',
    voidedReason: 'Audit server',
    voidedBy: 'manager',
    voidedAt: '2026-09-11T03:00:00Z'
};

const closed = {
    ...row,
    canVoid: false,
    voidBlockReason: 'CASH_SESSION_CLOSED'
};

const deferred = () => {
    let resolve;
    const promise = new Promise(done => {
        resolve = done;
    });
    return {
        promise,
        resolve
    };
};

const begin = async () => {
    await store.getState().begin(row);
    store.getState().edit('  Salah catat  ');
};

const openDialog = async user => {
    await user.click(await screen.findByRole('button', { name: 'Buka detail pengeluaran #29' }));
    const dialog = await screen.findByRole('dialog', { name: 'Detail pengeluaran #29' });
    const start = within(dialog).getByRole('button', { name: 'Batalkan pengeluaran' });
    await waitFor(() => expect(start).toBeEnabled());
    await user.click(start);
    const field = await within(dialog).findByLabelText(/Alasan pembatalan/);
    await waitFor(() => expect(field).toBeEnabled());
    return field;
};

beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    sessionStorage.clear();
    store.setState(store.getInitialState());
    expenseStore.setState(expenseStore.getInitialState());
    cashStore.setState(cashStore.getInitialState());
    authStore.setState({
        authStatus: 'authenticated',
        currentUser: {
            accountId: '101',
            username: 'cashier'
        }
    });
    expenseApi.getExpenseList.mockResolvedValue(response({
        content: [row],
        totalPages: 1
    }));
    expenseApi.getExpense.mockResolvedValue(response(row));
    expenseApi.voidExpense.mockResolvedValue(response(voided));
    cashApi.getSessionDetails.mockResolvedValue(response({
        id: 15,
        status: 'OPEN',
        expectedClosingCash: '876.5432'
    }));
    cashApi.getCurrentSession.mockResolvedValue(response({
        id: 99,
        status: 'OPEN'
    }));
});

it('fails closed for missing/unknown eligibility and validates nonblank bounded reasons', () => {
    for (const value of [{
        ...row,
        canVoid: undefined
    }, {
        ...row,
        voidBlockReason: 'NEW_RULE'
    }, closed, voided]) {
        expect(canVoidExpense(value)).toBe(false);
    }
    for (const reason of ['', '   ', 'x'.repeat(256)]) {
        expect(validateExpenseVoidReason(reason)).not.toBe('');
    }
    expect(validateExpenseVoidReason('x'.repeat(255))).toBe('');
});

it('renders backend eligibility and keeps audit detail available for every record', async () => {
    expenseApi.getExpenseList.mockResolvedValue(response({
        content: [row, {
            ...closed,
            id: 30
        }, {
            ...voided,
            id: 31
        }],
        totalPages: 1
    }));
    render(<ExpenseHistory />);
    expect(await screen.findByText('Dapat dibatalkan menurut server.')).toBeInTheDocument();
    expect(screen.getByText(/Sesi kas sudah ditutup/)).toBeInTheDocument();
    expect(screen.getByText(/Sudah dibatalkan. Catatan audit/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Buka detail pengeluaran/ })).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /^Batalkan pengeluaran/ })).not.toBeInTheDocument();
    expect(expenseApi.getExpense).not.toHaveBeenCalled();
});

it('requires a reason, focuses its error, and returns focus to the unchanged trigger after keyboard cancellation', async () => {
    const user = userEvent.setup();
    render(<ExpenseHistory />);
    const field = await openDialog(user);
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Konfirmasi pembatalan pengeluaran #29');
    await user.click(screen.getByRole('button', { name: 'Konfirmasi pembatalan' }));
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription('Alasan pembatalan wajib diisi.');
    await user.type(field, 'Batal');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Detail pengeluaran #29');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Batalkan pengeluaran' })).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Buka detail pengeluaran #29' })).toHaveFocus();
    expect(expenseApi.getExpenseList).toHaveBeenCalledTimes(1);
    expect(expenseApi.voidExpense).not.toHaveBeenCalled();
});

it('locks pending confirmation, renders original/server audit and drawer values, and refreshes history', async () => {
    const pending = deferred();
    expenseApi.voidExpense.mockReturnValue(pending.promise);
    const user = userEvent.setup();
    render(<ExpenseHistory />);
    const field = await openDialog(user);
    await user.type(field, '  Salah catat  ');
    expenseApi.getExpense.mockResolvedValue(response(voided));
    await user.dblClick(screen.getByRole('button', { name: 'Konfirmasi pembatalan' }));
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);
    expect(expenseApi.voidExpense).toHaveBeenCalledWith(29, { reason: 'Salah catat' });
    expect(field).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => pending.resolve(response(voided)));
    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByRole('status')).toHaveTextContent('Server mengonfirmasi pengeluaran sudah dibatalkan');
    expect(dialog.getByRole('status')).toHaveFocus();
    expect(dialog.getByRole('region', { name: 'Pengeluaran asli' })).toHaveTextContent('Asli');
    expect(dialog.getByRole('region', { name: 'Pembatalan tersimpan' })).toHaveTextContent('Audit server');
    expect(dialog.getByRole('region', { name: 'Pembatalan tersimpan' })).toHaveTextContent('manager');
    expect(dialog.getByRole('region', { name: 'Dampak sesi menurut server' })).toHaveTextContent('Rp 877');
    expect(cashApi.getSessionDetails).toHaveBeenCalledWith(15, { timeout: 15000 });
    expect(cashStore.getState().currentSession.id).toBe(99);
    expect(expenseApi.getExpenseList).toHaveBeenCalledTimes(2);
});

it.each([closed, voided])('refreshes stale list eligibility before allowing confirmation: $voidBlockReason', async record => {
    expenseApi.getExpense.mockResolvedValue(response(record));
    const user = userEvent.setup();
    render(<ExpenseHistory />);
    await user.click(await screen.findByRole('button', { name: 'Buka detail pengeluaran #29' }));
    await waitFor(() => expect(store.getState().pending).toBe(false));
    expect(screen.getByRole('dialog')).toHaveAccessibleName(record.voided
        ? 'Hasil pembatalan pengeluaran #29'
        : 'Detail pengeluaran #29');
    expect(screen.queryByRole('button', { name: 'Batalkan pengeluaran' })).not.toBeInTheDocument();
    expect(expenseApi.voidExpense).not.toHaveBeenCalled();
});

it('shows a definitive rejection, retains its reason, and permits an explicit corrected retry', async () => {
    expenseApi.voidExpense.mockRejectedValueOnce({ status: 422 });
    const user = userEvent.setup();
    render(<ExpenseHistory />);
    const field = await openDialog(user);
    await user.type(field, 'Salah alasan');
    await user.click(screen.getByRole('button', { name: 'Konfirmasi pembatalan' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Server menolak permintaan');
    expect(screen.getByRole('status')).toHaveFocus();
    expect(field).toHaveValue('Salah alasan');
    expect(field).toBeEnabled();
    expect(store.getState().attempt).toBeNull();
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);

    await user.clear(field);
    await user.type(field, 'Alasan diperbaiki');
    await user.click(screen.getByRole('button', { name: 'Konfirmasi pembatalan' }));
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(2);
});

it('preserves the reason and blocks another post after a close conflict', async () => {
    await begin();
    expenseApi.voidExpense.mockRejectedValue({
        status: 409,
        domainCode: 'cash_session_conflict'
    });
    expenseApi.getExpense.mockResolvedValue(response(closed));
    await store.getState().submit();
    expect(store.getState()).toMatchObject({
        record: closed,
        reason: 'Salah catat',
        attempt: null,
        pending: false
    });
    expect(store.getState().notice).toMatch(/sudah ditutup/);
    await store.getState().submit();
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);
});

it.each([{ status: 409 }, { status: 503 }, new Error('timeout')])('recovers uncertain/conflicting responses by GET and renders a prior reversal', async error => {
    await begin();
    expenseApi.voidExpense.mockRejectedValue(error);
    expenseApi.getExpense.mockResolvedValue(response(voided));
    await store.getState().submit();
    expect(store.getState()).toMatchObject({
        outcome: 'confirmed',
        attempt: null,
        record: voided
    });
    await store.getState().submit();
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);
});

it('persists uncertain intent, prevents duplicate calls, and replays the same reason after reload', async () => {
    await begin();
    const pending = deferred();
    expenseApi.voidExpense.mockReturnValueOnce(pending.promise);
    const posting = store.getState().submit();
    await store.getState().submit();
    store.getState().close();
    store.getState().edit('Changed');
    expect(store.getState().open).toBe(true);
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);
    expenseApi.getExpense.mockRejectedValue(new Error('offline'));
    pending.resolve(response({
        ...voided,
        id: 999
    }));
    await posting;
    const persisted = sessionStorage.getItem('bloom-expense-void-v1');
    store.setState(store.getInitialState());
    sessionStorage.setItem('bloom-expense-void-v1', persisted);
    await store.persist.rehydrate();
    expect(store.getState()).toMatchObject({
        attempt: 'Salah catat',
        outcome: 'uncertain',
        pending: false
    });
    expenseApi.voidExpense.mockRejectedValueOnce({
        status: 409,
        domainCode: 'cash_session_conflict'
    });
    await store.getState().submit();
    expect(store.getState().attempt).toBe('Salah catat');
    expenseApi.getExpense.mockResolvedValue(response(voided));
    await store.getState().submit();
    expect(expenseApi.voidExpense.mock.calls.every(call => call[0] === 29 && call[1].reason === 'Salah catat')).toBe(true);
    expect(store.getState().outcome).toBe('confirmed');
});

it('retains confirmed results when refresh fails, and retries reads without another POST', async () => {
    await begin();
    expenseApi.getExpense.mockRejectedValue(new Error('offline'));
    cashApi.getSessionDetails.mockRejectedValue(new Error('offline'));
    await store.getState().submit();
    expect(store.getState()).toMatchObject({
        outcome: 'confirmed',
        record: voided,
        refreshError: true
    });
    expenseApi.getExpense.mockResolvedValue(response(voided));
    cashApi.getSessionDetails.mockResolvedValue(response({
        id: 15,
        status: 'CLOSED',
        expectedClosingCash: '1'
    }));
    await store.getState().refresh();
    await store.getState().submit();
    expect(store.getState().refreshError).toBe(false);
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);
});

it('posts a tagged expense, clears a failed session read after void, and opens a fresh form from history', async () => {
    const session = {
        id: 19,
        status: 'OPEN',
        expectedClosingCash: null
    };
    let record;
    cashApi.getCurrentSession.mockResolvedValue(response(session));
    cashApi.getSessionDetails.mockResolvedValue(response(session));
    cashApi.getExpectedCash.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(response({
        sessionId: 19,
        expectedClosingCash: '95000'
    }));
    expenseApi.createExpense.mockImplementation(async request => {
        record = {
            ...row,
            id: 6801,
            amount: request.amount,
            category: request.category,
            description: request.description,
            cashSessionId: request.expectedCashSessionId
        };
        return response(record);
    });
    expenseApi.getExpenseList.mockImplementation(async () => response({
        content: [record],
        totalPages: 1
    }));
    expenseApi.getExpense.mockImplementation(async () => response(record));
    expenseApi.voidExpense.mockImplementation(async (_id, { reason }) => {
        record = {
            ...record,
            voided: true,
            canVoid: false,
            voidBlockReason: 'ALREADY_VOIDED',
            voidedReason: reason,
            voidedBy: 'cashier',
            voidedAt: '2026-11-29T02:59:59.999999729Z'
        };
        const posted = record;
        record = {
            ...record,
            voidedAt: '2026-11-29T03:00:00Z'
        };
        return response(posted);
    });

    const user = userEvent.setup();
    render(
        <Routes>
            <Route path="/expenses/new" element={ <ExpenseCreate /> } />
            <Route path="/expenses" element={ <ExpenseHistory /> } />
        </Routes>,
        { route: '/expenses/new' }
    );
    await user.type(await screen.findByLabelText(/Nominal pengeluaran/), '25000');
    await user.type(screen.getByLabelText(/Alasan \/ catatan/), 'QA-R68-EXP-6801');
    await user.click(screen.getByRole('button', { name: 'Tinjau pengeluaran' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Catat pengeluaran' }));
    await user.click(await screen.findByRole('link', { name: 'Lihat di riwayat' }));

    await user.click(await screen.findByRole('button', { name: 'Buka detail pengeluaran #6801' }));
    await user.click(await screen.findByRole('button', { name: 'Batalkan pengeluaran' }));
    await user.type(screen.getByLabelText(/Alasan pembatalan/), 'QA-R68-VOID-6801');
    await user.click(screen.getByRole('button', { name: 'Konfirmasi pembatalan' }));
    const result = within(await screen.findByRole('dialog', { name: 'Hasil pembatalan pengeluaran #6801' }));
    expect(await result.findByText(/Sebagian data sesi terbaru gagal dimuat/)).toBeInTheDocument();

    await user.click(result.getByRole('button', { name: 'Muat detail terbaru' }));
    await waitFor(() => expect(result.queryByText(/Sebagian data sesi terbaru gagal dimuat/)).not.toBeInTheDocument());
    expect(await result.findByText('Rp 95.000')).toBeInTheDocument();
    expect(store.getState().record.voidedAt).toBe('2026-11-29T03:00:00Z');
    expect(result.queryByRole('button', { name: /Konfirmasi pembatalan|Pulihkan pembatalan/ })).not.toBeInTheDocument();
    await user.click(result.getByRole('button', { name: 'Selesai' }));
    await user.click(await screen.findByRole('link', { name: 'Catat pengeluaran' }));

    expect(await screen.findByLabelText(/Nominal pengeluaran/)).toHaveValue('');
    expect(screen.queryByRole('region', { name: 'Hasil pengeluaran dari server' })).not.toBeInTheDocument();
    expect(expenseApi.createExpense).toHaveBeenCalledTimes(1);
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);
    expect(cashApi.getExpectedCash).toHaveBeenCalledWith(19, { timeout: 15000 });
    expect(cashStore.getState().currentSession).toEqual(session);
}, 15000);

it('keeps a tagged unresolved expense when entering the form from history', async () => {
    const session = {
        id: 19,
        status: 'OPEN'
    };
    cashApi.getCurrentSession.mockResolvedValue(response(session));
    expenseApi.createExpense.mockRejectedValueOnce(new Error('response lost'));
    expenseStore.getState().select();
    await cashStore.getState().getCurrentSession();
    await expenseStore.getState().submit({
        ownerAccountId: '101',
        request: {
            amount: 25000,
            category: 'STORE_OPERATIONAL',
            description: 'QA-R68-EXP-RECOVERY',
            expectedCashSessionId: 19
        }
    });
    const attempt = expenseStore.getState().attempt;
    expect(attempt?.request.description).toBe('QA-R68-EXP-RECOVERY');

    const user = userEvent.setup();
    render(
        <Routes>
            <Route path="/expenses/new" element={ <ExpenseCreate /> } />
            <Route path="/expenses" element={ <ExpenseHistory /> } />
        </Routes>,
        { route: '/expenses' }
    );
    await user.click(screen.getByRole('link', { name: 'Catat pengeluaran' }));

    expect(await screen.findByText(/Hasil pengeluaran belum pasti/)).toBeInTheDocument();
    expect(expenseStore.getState().attempt).toEqual(attempt);
    expect(expenseApi.createExpense).toHaveBeenCalledTimes(1);
});

it('blocks another account from displaying or replaying an unresolved attempt', async () => {
    await begin();
    expenseApi.voidExpense.mockRejectedValue(new Error('offline'));
    expenseApi.getExpense.mockRejectedValue(new Error('offline'));
    await store.getState().submit();
    authStore.setState({
        currentUser: {
            accountId: '202',
            username: 'cashier'
        }
    });
    render(<ExpenseHistory />);
    expect(screen.getByText(/dikunci untuk identitas akun asal/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await store.getState().submit();
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);
});

it('quarantines username-only reversal recovery without displaying or replaying it', async () => {
    store.setState({
        owner: 'cashier',
        ownerAccountId: null,
        record: row,
        reason: 'Legacy reason',
        attempt: 'Legacy reason',
        open: true,
        outcome: 'uncertain'
    });

    render(<ExpenseHistory />);

    expect(screen.getByRole('alert')).toHaveTextContent('identitas akun tetap');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await store.getState().submit();
    expect(expenseApi.voidExpense).not.toHaveBeenCalled();
});

it('blocks sending if recovery cannot be saved and handles detail read failures without mutation', async () => {
    expenseApi.getExpense.mockRejectedValueOnce(new Error('offline'));
    await store.getState().begin(row);
    expect(store.getState().outcome).toBe('readError');
    await store.getState().submit();
    expect(expenseApi.voidExpense).not.toHaveBeenCalled();
    await store.getState().refresh();
    store.getState().edit('Salah');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('full');
    });
    await store.getState().submit();
    expect(store.getState().outcome).toBe('storageError');
    expect(expenseApi.voidExpense).not.toHaveBeenCalled();
});

it('does not invalidate history for repeated unchanged eligibility reads', async () => {
    await begin();
    await store.getState().refresh();
    await store.getState().refresh();

    expect(store.getState().historyRevision).toBe(0);

    expenseApi.getExpense.mockResolvedValue(response(closed));
    await store.getState().refresh();
    expect(store.getState().historyRevision).toBe(1);
    await store.getState().refresh();
    expect(store.getState().historyRevision).toBe(1);
});

it('invalidates once when recovery discovers a void, without invalidating later unchanged reads', async () => {
    await begin();
    expenseApi.voidExpense.mockRejectedValue(new Error('timeout'));
    expenseApi.getExpense.mockResolvedValue(response(voided));

    await store.getState().submit();
    await store.getState().refresh();

    expect(store.getState().historyRevision).toBe(1);
});

it('retains a confirmed POST when a stale GET reports the expense as active', async () => {
    await begin();
    await store.getState().submit();

    expect(store.getState()).toMatchObject({
        record: voided,
        outcome: 'confirmed',
        attempt: null,
        refreshError: true,
        historyRevision: 1
    });

    await store.getState().refresh();
    await store.getState().submit();
    expect(store.getState().record).toEqual(voided);
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);
});

it.each([
    { amount: '12.1251' },
    { category: 'OTHER' },
    { description: 'Changed' },
    { operationalExpense: false },
    { createdAt: '2026-09-12T02:00:00Z' },
    { createdBy: 'another' }
])('rejects changed original facts in POST and recovery GET: %j', async changed => {
    await begin();
    const altered = {
        ...voided,
        ...changed
    };
    expenseApi.voidExpense.mockResolvedValue(response(altered));
    expenseApi.getExpense.mockResolvedValue(response(altered));

    await store.getState().submit();

    expect(store.getState()).toMatchObject({
        record: row,
        outcome: 'uncertain',
        attempt: 'Salah catat',
        refreshError: true
    });
});

it('compares equivalent decimals exactly and rejects malformed values or replacement void audit', () => {
    for (const amount of ['12.125', '00012.125000', 12.125]) {
        expect(validExpenseVoidRecord({
            ...voided,
            amount
        }, row)).toBe(true);
    }

    for (const amount of [null, '', 'NaN', '12.1251']) {
        expect(validExpenseVoidRecord({
            ...voided,
            amount
        }, row)).toBe(false);
    }

    expect(validExpenseVoidRecord({
        ...voided,
        voidedReason: 'Replacement audit'
    }, voided)).toBe(false);
    expect(validExpenseVoidRecord({
        ...row,
        canVoid: undefined
    }, row)).toBe(false);
    expect(validExpenseVoidRecord({
        ...row,
        canVoid: false,
        voidBlockReason: null
    }, row)).toBe(false);
});

it('preserves an unresolved attempt across owner changes and rehydration without freeing other reversal actions', async () => {
    await begin();
    expenseApi.voidExpense.mockRejectedValue(new Error('timeout'));
    expenseApi.getExpense.mockRejectedValue(new Error('offline'));
    await store.getState().submit();

    const persisted = sessionStorage.getItem('bloom-expense-void-v1');
    store.setState(store.getInitialState());
    sessionStorage.setItem('bloom-expense-void-v1', persisted);
    await store.persist.rehydrate();

    authStore.setState({
        currentUser: {
            accountId: '202',
            username: 'cashier'
        }
    });
    render(<ExpenseHistory />);
    expect(await screen.findByRole('button', { name: 'Buka detail pengeluaran #29' })).toBeDisabled();
    await store.getState().begin({
        ...row,
        id: 40
    });
    await store.getState().submit();
    expect(store.getState().record.id).toBe(29);
    expect(expenseApi.voidExpense).toHaveBeenCalledTimes(1);

    await act(async () => {
        authStore.setState({
            currentUser: {
                accountId: '101',
                username: 'cashier'
            }
        });
    });
    await waitFor(() => expect(store.getState().pending).toBe(false));
    expenseApi.voidExpense.mockResolvedValue(response(voided));
    expenseApi.getExpense.mockResolvedValue(response(voided));
    await act(async () => store.getState().submit());
    expect(store.getState().outcome).toBe('confirmed');
});
