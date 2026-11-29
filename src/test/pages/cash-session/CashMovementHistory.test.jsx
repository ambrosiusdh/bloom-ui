import { Link, Route, Routes, useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import api from '@api/index.js';
import CashSessionDetail from '@pages/cash-session/CashSessionDetail.jsx';
import GoodsReceiptDetail from '@pages/goods-receipt/GoodsReceiptDetail.jsx';
import SaleDetail from '@pages/sale/SaleDetail.jsx';
import useSaleStore from '@stores/modules/sale.js';
import { act, render, screen, waitFor, within } from '@/test/render.jsx';

vi.mock('@api/index.js', () => ({ default: vi.fn() }));

const DETAIL = '/api/cash-sessions/19';
const SUMMARY = `${ DETAIL }/expected-cash`;
const LEDGER = `${ DETAIL }/movements`;
const RECORDED_AT = '2026-11-19T02:15:00Z';
const openSession = {
    id: 19,
    openingCash: '100000.0000',
    status: 'OPEN',
    openedAt: RECORDED_AT,
    openedBy: 'admin'
};
const emptySummary = {
    sessionId: 19,
    openingCash: '100000.0000',
    totalCashIn: '0.0000',
    totalCashOut: '0.0000',
    expectedClosingCash: '100000.0000'
};
const sale = {
    id: 81,
    direction: 'IN',
    amount: '25000.0001',
    movementType: 'SALE_PAYMENT',
    sourceType: 'SALE',
    sourceId: 51,
    referenceNo: 'SALE/IX-2026/0004',
    recordedAt: RECORDED_AT,
    actor: 'kasir-1'
};
const expense = {
    id: 82,
    direction: 'OUT',
    amount: '2500.0000',
    movementType: 'EXPENSE',
    sourceType: 'EXPENSE',
    sourceId: 41,
    referenceNo: 'EXPENSE-41',
    recordedAt: RECORDED_AT,
    actor: 'kasir-1'
};
const expenseReversal = {
    ...expense,
    id: 83,
    direction: 'IN',
    movementType: 'EXPENSE_REVERSAL',
    referenceNo: 'EXPENSE-41-VOID',
    actor: 'manajer'
};
const paymentId = 57;
const paymentReference = `SUPPLIER-PAYMENT-${ paymentId }`;
const payment = {
    ...expense,
    id: 84,
    amount: '15000.0010',
    movementType: 'SUPPLIER_PAYMENT',
    sourceType: 'SUPPLIER_PAYMENT',
    sourceId: paymentId,
    referenceNo: paymentReference
};
const paymentReversal = {
    ...payment,
    id: 85,
    direction: 'IN',
    movementType: 'SUPPLIER_PAYMENT_REVERSAL',
    referenceNo: `${ paymentReference }-VOID`
};
const receiptCode = 'Vendor/Cash/0042';
const cashPaymentSource = {
    sourceStatus: 'AVAILABLE',
    sourceUrl: '/api/goods-receipts/payments?code=Vendor%2FCash%2F0042',
    paymentId,
    paymentReference,
    receiptId: 42,
    receiptCode
};

const response = data => ({ data: { data } });

const pageData = (content, totalPages = 0, totalElements = 0) => ({
    content,
    totalPages,
    totalElements
});

function SessionListLink() {
    const { pathname, search } = useLocation();

    return (
        <Link to="/cash-sessions/19?movementSize=10" state={ { from: `${ pathname }${ search }` } }>
            Buka sesi kas
        </Link>
    );
}

const showDetail = (route = '/cash-sessions/19') => render(
    <Routes>
        <Route path="/cash-sessions" element={ <SessionListLink /> } />
        <Route path="/cash-sessions/:sessionId" element={ <CashSessionDetail /> } />
        <Route path="/sales/:code" element={ <SaleDetail /> } />
        <Route path="/goods-receipts/:code" element={ <GoodsReceiptDetail /> } />
    </Routes>,
    { route }
);

const summarySection = () => within(screen.getByRole('region', { name: 'Ringkasan kas seluruh sesi' }));

describe('cash-session movement history', () => {
    beforeEach(() => {
        api.mockReset();
        useSaleStore.setState({
            saleDetails: null,
            saleDetailStatus: 'idle',
            saleDetailError: null
        });
    });

    it('shows opening and expected cash of Rp 100.000 with zero movement on an empty open session', async () => {
        api.mockImplementation(async request => {
            switch (request.url) {
                case DETAIL: return response(openSession);
                case SUMMARY: return response(emptySummary);
                case LEDGER: return response(pageData([]));
                default: throw new Error('Unexpected request');
            }
        });

        showDetail();

        const history = await screen.findByRole('region', { name: 'Riwayat pergerakan kas' });
        expect(await within(history).findByText('Belum ada pergerakan kas yang tercatat pada sesi ini.')).toBeVisible();
        expect(summarySection().getByText('Kas awal').nextSibling).toHaveTextContent(/^Rp 100\.000$/);
        expect(summarySection().getByText('Kas diharapkan').nextSibling).toHaveTextContent(/^Rp 100\.000$/);
        expect(summarySection().getByText('Kas masuk').nextSibling).toHaveTextContent(/^Rp 0$/);
        expect(summarySection().getByText('Kas keluar').nextSibling).toHaveTextContent(/^Rp 0$/);
        expect(within(history).getByText(/Pembayaran nontunai tidak memengaruhi/)).toBeVisible();
        expect(api.mock.calls.map(([request]) => request.url)).toEqual([DETAIL, SUMMARY, LEDGER]);
        expect(api.mock.calls.every(([request]) => request.method === 'GET')).toBe(true);
    });

    it('keeps session totals across server pages and navigates from a sale reference and back', async () => {
        api.mockImplementation(async request => {
            switch (request.url) {
                case DETAIL: return response(openSession);
                case SUMMARY: return response({
                    ...emptySummary,
                    totalCashIn: '42500.0011',
                    totalCashOut: '17500.0010',
                    expectedClosingCash: '125000.0001'
                });
                case LEDGER: return response(request.params.page === 1
                    ? pageData([paymentReversal, payment, expenseReversal, expense], 2, 23) : pageData([sale], 2, 23));
                case '/api/sales/details': return response({
                    code: sale.referenceNo,
                    sessionId: 19,
                    totalAmount: '25000',
                    saleItems: []
                });
                default: throw new Error('Unexpected request');
            }
        });
        const user = userEvent.setup();
        showDetail('/cash-sessions?page=3&status=OPEN');
        await user.click(screen.getByRole('link', { name: 'Buka sesi kas' }));

        const list = await screen.findByRole('list', { name: 'Daftar pergerakan kas' });
        const paymentRow = within(list).getByText(paymentReference).closest('li');
        expect(within(paymentRow).getByText('Pembayaran pemasok')).toBeVisible();
        expect(within(paymentRow).getByText('Rp 15.000')).toBeVisible();
        expect(within(paymentRow).queryByRole('link')).not.toBeInTheDocument();
        expect(within(paymentRow).getByText('Informasi untuk membuka riwayat pembayaran pemasok belum lengkap.')).toBeVisible();
        const reversals = within(list).getAllByText('Pembalikan').map(label => label.closest('li'));
        expect(reversals[0]).toHaveTextContent(paymentReversal.referenceNo);
        expect(within(reversals[0]).getByText('Informasi untuk membuka riwayat pembayaran pemasok belum lengkap.')).toBeVisible();
        expect(within(reversals[0]).queryByRole('link')).not.toBeInTheDocument();
        expect(reversals[1]).toHaveTextContent('EXPENSE-41-VOID');
        expect(within(list).getByRole('button', { name: 'Buka detail pengeluaran EXPENSE-41' })).toBeVisible();
        expect(summarySection().getByText('Kas keluar').nextSibling).toHaveTextContent('Rp 17.500');

        const next = screen.getByRole('button', { name: 'Berikutnya' });
        next.focus();
        await user.keyboard('{Enter}');
        const link = await screen.findByRole('link', { name: 'Buka detail penjualan SALE/IX-2026/0004' });
        expect(next).toHaveFocus();
        expect(link).toHaveAttribute('href', '/sales/SALE%2FIX-2026%2F0004');
        const row = link.closest('li');
        expect(within(row).getByText('Masuk')).toBeVisible();
        expect(within(row).getByText('Rp 25.000')).toBeVisible();
        expect(within(row).getByText('19 Nov 2026, 09.15 WIB')).toHaveAttribute('datetime', RECORDED_AT);
        expect(within(row).getByText('kasir-1')).toBeVisible();
        expect(screen.getByText('Halaman 2 dari 2 · 23 pergerakan')).toBeVisible();
        expect(summarySection().getByText('Kas diharapkan').nextSibling).toHaveTextContent('Rp 125.000');
        expect(api.mock.calls.filter(([request]) => request.url === SUMMARY)).toHaveLength(1);

        await user.tab();
        expect(link).toHaveFocus();
        await user.keyboard('{Enter}');
        expect(await screen.findByRole('heading', { name: 'SALE/IX-2026/0004' })).toBeVisible();
        expect(api).toHaveBeenLastCalledWith(expect.objectContaining({
            url: '/api/sales/details',
            method: 'GET',
            params: { code: sale.referenceNo }
        }), { useLoader: false });
        expect(screen.getByRole('button', { name: 'Kembali ke pergerakan kas' })).toHaveFocus();
        await user.keyboard('{Enter}');
        expect(await screen.findByText('Halaman 2 dari 2 · 23 pergerakan')).toBeVisible();
        expect(screen.getByRole('heading', { name: 'Detail Sesi Kas #19' })).toBeVisible();
        expect(screen.getByRole('combobox', { name: 'Per halaman' })).toHaveTextContent('10');
        expect(screen.getByRole('link', { name: 'Kembali ke riwayat' }))
            .toHaveAttribute('href', '/cash-sessions?page=3&status=OPEN');
        expect(api.mock.calls.every(([request]) => request.method === 'GET')).toBe(true);
    });

    it('explains undocumented movement types and missing identifiers without a source action', async () => {
        api.mockImplementation(async request => {
            switch (request.url) {
                case DETAIL: return response(openSession);
                case SUMMARY: return response(emptySummary);
                case LEDGER: return response(pageData([
                    {
                        ...sale,
                        referenceNo: null
                    },
                    {
                        ...expense,
                        sourceId: 0
                    },
                    {
                        ...payment,
                        movementType: 'UNKNOWN',
                        sourceType: 'CASH_ADJUSTMENT'
                    }
                ], 1, 3));
                default: throw new Error('Unexpected request');
            }
        });
        showDetail();

        const list = await screen.findByRole('list', { name: 'Daftar pergerakan kas' });
        expect(within(list).getByText(/nomor penjualan tidak tercatat/)).toBeVisible();
        expect(within(list).getByText(/ID sumber tidak valid atau tidak tercatat/)).toBeVisible();
        expect(within(list).getByText('Detail untuk jenis pergerakan ini belum tersedia.')).toBeVisible();
        expect(within(list).queryByRole('link')).not.toBeInTheDocument();
        expect(within(list).queryByRole('button')).not.toBeInTheDocument();
    });

    it('opens payment history from the ledger response and restores the closed session page and size', async () => {
        const sessionId = 27;
        const detailPath = `/cash-sessions/${ sessionId }`;
        const sessionPath = `/api${ detailPath }`;
        const ledgerPath = `${ sessionPath }/movements`;
        const expectedCashPath = `${ sessionPath }/expected-cash`;
        const availablePayment = {
            ...payment,
            ...cashPaymentSource,
            sessionId,
            amount: 15000,
            originalMovementId: null
        };
        let ledgerContent = [{
            ...payment,
            sessionId,
            amount: 15000
        }];

        api.mockImplementation(async request => {
            switch (request.url) {
                case sessionPath: return response({
                    ...openSession,
                    id: sessionId,
                    status: 'CLOSED',
                    closedAt: RECORDED_AT
                });
                case expectedCashPath: return response({
                    ...emptySummary,
                    sessionId
                });
                case ledgerPath: {
                    const body = JSON.stringify({ data: pageData(ledgerContent, 3, 21) });
                    return { data: request.transformResponse(body) };
                }
                case '/api/goods-receipts/details': return response({
                    code: receiptCode,
                    status: 'POSTED',
                    paymentStatus: 'PAID',
                    items: []
                });
                case '/api/goods-receipts/payments': return response(pageData([{
                    id: paymentId,
                    receiptCode,
                    paymentReference,
                    paymentMethod: 'CASH',
                    amount: '15000',
                    cashSessionId: sessionId
                }], 1, 1));
                default: throw new Error('Unexpected request');
            }
        });

        const user = userEvent.setup();
        showDetail(`${ detailPath }?movementPage=2&movementSize=10`);

        expect(await screen.findByText('Informasi untuk membuka riwayat pembayaran pemasok belum lengkap.')).toBeVisible();
        ledgerContent = [
            availablePayment,
            {
                ...paymentReversal,
                ...cashPaymentSource,
                sessionId,
                amount: 15000,
                originalMovementId: payment.id
            }
        ];
        await user.click(screen.getByRole('button', { name: 'Muat ulang riwayat' }));

        const paymentLink = await screen.findByRole('link', {
            name: `Buka riwayat pembayaran pemasok ${ paymentReference }`
        });
        const reversalLink = screen.getByRole('link', {
            name: `Buka riwayat pembayaran pemasok ${ paymentReversal.referenceNo }`
        });
        const receiptPath = '/goods-receipts/Vendor%2FCash%2F0042#supplier-payment-history';
        expect(paymentLink).toHaveAttribute('href', receiptPath);
        expect(reversalLink).toHaveAttribute('href', receiptPath);
        expect(api.mock.calls.map(([request]) => request.url)).toEqual([
            sessionPath, expectedCashPath, ledgerPath, expectedCashPath, ledgerPath
        ]);

        screen.getByRole('button', { name: 'Berikutnya' }).focus();
        await user.tab();
        expect(paymentLink).toHaveFocus();
        await user.keyboard('{Enter}');

        const history = await screen.findByRole('region', { name: 'Riwayat pembayaran' });
        expect(within(history).getByRole('heading', { name: 'Riwayat pembayaran' })).toHaveFocus();
        expect(await within(history).findByText(paymentReference)).toBeVisible();
        expect(within(history).getByText(/^Rp 15\.000$/)).toBeVisible();
        expect(api).toHaveBeenCalledWith(expect.objectContaining({
            url: '/api/goods-receipts/details',
            method: 'GET',
            params: { code: receiptCode }
        }), { useLoader: false });
        expect(api).toHaveBeenCalledWith(expect.objectContaining({
            url: '/api/goods-receipts/payments',
            method: 'GET',
            params: {
                code: receiptCode,
                page: 1,
                size: 10
            }
        }), { useLoader: false });

        await user.tab({ shift: true });
        expect(screen.getByRole('button', { name: 'Kembali ke pergerakan kas' })).toHaveFocus();
        await user.keyboard('{Enter}');
        expect(await screen.findByText('Halaman 2 dari 3 · 21 pergerakan')).toBeVisible();
        expect(screen.getByRole('heading', { name: `Detail Sesi Kas #${ sessionId }` })).toBeVisible();
        expect(screen.getByRole('combobox', { name: 'Per halaman' })).toHaveTextContent('10');
        expect(api.mock.calls.filter(([request]) => request.url === ledgerPath).map(([request]) => request.params))
            .toEqual(Array.from({ length: 3 }, () => ({
                page: 2,
                size: 10
            })));
        expect(api.mock.calls.every(([request]) => request.method === 'GET')).toBe(true);
    });

    it('distinguishes an unresolved payment source from incomplete payment navigation data', async () => {
        api.mockImplementation(async request => {
            switch (request.url) {
                case DETAIL: return response(openSession);
                case SUMMARY: return response(emptySummary);
                case LEDGER: return response(pageData([
                    {
                        ...payment,
                        sourceStatus: 'UNAVAILABLE',
                        sourceUrl: null,
                        paymentId: null,
                        paymentReference: null,
                        receiptId: null,
                        receiptCode: null
                    },
                    {
                        ...paymentReversal,
                        ...cashPaymentSource,
                        receiptCode: null
                    }
                ], 1, 2));
                default: throw new Error('Unexpected request');
            }
        });
        showDetail();

        const list = await screen.findByRole('list', { name: 'Daftar pergerakan kas' });
        expect(within(list).getByText(/nomor penerimaan terkait tidak tersedia/)).toBeVisible();
        expect(within(list).getByText('Informasi untuk membuka riwayat pembayaran pemasok belum lengkap.')).toBeVisible();
        expect(within(list).queryByRole('link')).not.toBeInTheDocument();
        expect(api.mock.calls.map(([request]) => request.url)).toEqual([DETAIL, SUMMARY, LEDGER]);
    });

    it('explains a missing sale and returns to the movement page', async () => {
        api.mockImplementation(async request => {
            switch (request.url) {
                case DETAIL: return response(openSession);
                case SUMMARY: return response(emptySummary);
                case LEDGER: return response(pageData([sale], 3, 21));
                case '/api/sales/details': throw Object.assign(new Error('Not found'), { status: 404 });
                default: throw new Error('Unexpected request');
            }
        });
        const user = userEvent.setup();
        showDetail('/cash-sessions/19?movementPage=2&movementSize=10');

        await user.click(await screen.findByRole('link', { name: `Buka detail penjualan ${ sale.referenceNo }` }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Penjualan yang dirujuk tidak ditemukan.');
        await user.click(screen.getByRole('button', { name: 'Kembali ke pergerakan kas' }));
        expect(await screen.findByText('Halaman 2 dari 3 · 21 pergerakan')).toBeVisible();
    });

    it('opens the originating expense through a read-only detail request and restores keyboard focus', async () => {
        api.mockImplementation(async request => {
            switch (request.url) {
                case DETAIL: return response(openSession);
                case SUMMARY: return response(emptySummary);
                case LEDGER: return response(pageData([expenseReversal, expense], 1, 2));
                case '/api/expenses/41': return response({
                    id: 41,
                    amount: '2500.0000',
                    cashSessionId: 19,
                    category: 'FOOD_AND_DRINK',
                    voided: true,
                    voidedReason: 'Pencatatan ganda',
                    createdBy: 'kasir-1',
                    createdAt: RECORDED_AT
                });
                default: throw new Error('Unexpected request');
            }
        });
        const user = userEvent.setup();
        showDetail();

        const trigger = await screen.findByRole('button', { name: 'Buka detail pengeluaran EXPENSE-41-VOID' });
        await user.click(trigger);
        const dialog = screen.getByRole('dialog', { name: 'Detail sumber pergerakan kas' });
        expect(await within(dialog).findByText('Pencatatan ganda')).toBeVisible();
        expect(within(dialog).getAllByRole('button')).toEqual([within(dialog).getByRole('button', { name: 'Tutup' })]);
        expect(api).toHaveBeenLastCalledWith(expect.objectContaining({
            url: '/api/expenses/41',
            method: 'GET'
        }), undefined);

        await user.keyboard('{Escape}');
        await waitFor(() => expect(trigger).toHaveFocus());
    });

    it('explains a missing expense inside the ledger and keeps the dialog dismissible', async () => {
        api.mockImplementation(async request => {
            switch (request.url) {
                case DETAIL: return response(openSession);
                case SUMMARY: return response(emptySummary);
                case LEDGER: return response(pageData([expense], 1, 1));
                case '/api/expenses/41': throw Object.assign(new Error('Not found'), { status: 404 });
                default: throw new Error('Unexpected request');
            }
        });
        const user = userEvent.setup();
        showDetail();

        const trigger = await screen.findByRole('button', { name: 'Buka detail pengeluaran EXPENSE-41' });
        trigger.focus();
        await user.keyboard('{Enter}');
        const dialog = screen.getByRole('dialog', { name: 'Detail sumber pergerakan kas' });
        expect(await within(dialog).findByRole('alert')).toHaveTextContent('Pengeluaran yang dirujuk tidak ditemukan.');
        await user.keyboard('{Escape}');
        await waitFor(() => expect(trigger).toHaveFocus());
    });

    it('recovers a failed ledger read on the same page using refresh', async () => {
        let rejectInitialLedger;
        const initialLedger = new Promise((_, reject) => {
            rejectInitialLedger = reject;
        });
        api.mockImplementation(async request => {
            switch (request.url) {
                case DETAIL: return response(openSession);
                case SUMMARY: return response(emptySummary);
                case LEDGER: return initialLedger;
                default: throw new Error('Unexpected request');
            }
        });
        const user = userEvent.setup();
        showDetail('/cash-sessions/19?movementPage=2&movementSize=10');

        expect(await screen.findByText('Memuat pergerakan kas...')).toBeVisible();
        const refresh = screen.getByRole('button', { name: 'Muat ulang riwayat' });
        expect(refresh).toHaveAttribute('aria-disabled', 'true');
        expect(summarySection().getByText('Kas diharapkan').nextSibling).toHaveTextContent('Rp 100.000');
        await act(async () => {
            rejectInitialLedger(new Error('Offline'));
        });
        expect(await screen.findByText(/Daftar pergerakan kas gagal dimuat/)).toBeVisible();
        api.mockImplementation(async request => request.url === LEDGER
            ? response(pageData([sale], 3, 21)) : response(emptySummary));
        await user.click(refresh);
        expect(await screen.findByText('Halaman 2 dari 3 · 21 pergerakan')).toBeVisible();
        expect(refresh).toHaveFocus();
        expect(api.mock.calls.filter(([request]) => request.url === LEDGER).map(([request]) => request.params))
            .toEqual(Array.from({ length: 2 }, () => ({
                page: 2,
                size: 10
            })));
        expect(api.mock.calls.filter(([request]) => request.url === SUMMARY)).toHaveLength(2);
    });
});
