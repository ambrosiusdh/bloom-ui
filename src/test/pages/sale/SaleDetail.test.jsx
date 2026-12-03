import { Link, Routes, Route } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SaleDetail from '@pages/sale/SaleDetail.jsx';
import useSaleStore from '@stores/modules/sale.js';
import { act, fireEvent, render, screen, waitFor, within } from '@/test/render.jsx';

const saleApi = vi.hoisted(() => ({
    createSale: vi.fn(),
    getSaleDetails: vi.fn(),
    getSaleList: vi.fn(),
    printReceipt: vi.fn()
}));

vi.mock('@api/sale.js', () => ({ default: saleApi }));

const sale = {
    code: 'SALE/VIII-2026/0001',
    sessionId: 7,
    saleStatus: 'COMPLETED',
    paymentStatus: 'PAID',
    correctionStatus: 'NONE',
    createdAt: '2026-08-11T02:00:00Z',
    createdBy: 'Kasir',
    paymentType: 'CASH',
    subtotalAmount: '12500.0000',
    discountAmount: '0.0000',
    totalAmount: '12500.0000',
    paidAmount: '20000.0000',
    changeAmount: '7500.0000',
    saleItems: []
};

const deferred = () => {
    let resolve;
    let reject;
    const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, reject, resolve };
};

const renderSaleDetail = (routeSale = sale) => render(
    <Routes>
        <Route path="/sales/:code" element={ <SaleDetail /> } />
    </Routes>,
    { route: `/sales/${ encodeURIComponent(routeSale.code) }` }
);

const getReadyPrintButton = async () => {
    const printButton = await screen.findByRole('button', { name: 'Cetak ulang struk' });
    await waitFor(() => expect(printButton).toBeEnabled());
    return printButton;
};

describe('SaleDetail receipt reprint', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useSaleStore.setState({
            saleDetails: null,
            saleDetailStatus: 'idle',
            saleDetailError: null
        });
        useSaleStore.setState({ saleDetails: {}, receiptPrintStateBySale: {} });
        saleApi.getSaleDetails.mockResolvedValue({ data: { data: sale } });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('renders backend statuses, tender/change, session, and persisted fractional line facts', async () => {
        saleApi.getSaleDetails.mockResolvedValue({ data: { data: {
            ...sale,
            paidAmount: '0.0000',
            saleItems: [{
                item: { sku: 'KAIN-1', name: 'Kain', baseUnitOfMeasure: 'METER' },
                stockLocation: 'STORE',
                quantity: '1.2500',
                unitPrice: '10000.0000',
                subtotal: '12500.0000'
            }]
        } } });

        renderSaleDetail();

        expect(await screen.findByLabelText('Status pembayaran: Lunas')).toBeInTheDocument();
        expect(screen.getByLabelText('Status koreksi: Tanpa pembatalan/retur'))
            .toBeInTheDocument();
        expect(screen.getByText('#7')).toBeInTheDocument();
        expect(screen.getByText('Kembalian').nextSibling).toHaveTextContent('Rp 7.500');
        expect(screen.getAllByText('1,25 meter')).not.toHaveLength(0);
        expect(screen.getAllByText('Toko')).not.toHaveLength(0);
        expect(screen.getByRole('heading', { level: 1, name: 'Detail penjualan' }))
            .toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'Nilai dari server' }))
            .toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'Barang terjual' }))
            .toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'Struk penjualan' }))
            .toBeInTheDocument();
    });

    it.each(['CASH', 'QRIS'])('displays a read-only %s receipt from the saved sale', async paymentType => {
        saleApi.getSaleDetails.mockResolvedValue({ data: { data: {
            ...sale,
            paymentType,
            saleItems: [{
                item: {
                    sku: 'QA-R10-LINE',
                    name: 'QA R10 line',
                    baseUnitOfMeasure: 'PIECE'
                },
                stockLocation: 'STORE',
                quantity: '1',
                unitPrice: '12500',
                subtotal: '12500'
            }]
        } } });
        const user = userEvent.setup();
        renderSaleDetail();

        const trigger = await screen.findByRole('button', { name: 'Lihat struk' });
        await user.click(trigger);
        const receipt = screen.getByRole('dialog', { name: 'Struk penjualan' });
        expect(receipt).toHaveTextContent(sale.code);
        expect(receipt).toHaveTextContent('QA R10 line');
        expect(receipt).toHaveTextContent('TotalRp 12.500');
        expect(receipt).toHaveTextContent(paymentType);
        expect(within(receipt).getAllByRole('button')).toHaveLength(1);
        expect(within(receipt).queryByRole('textbox')).not.toBeInTheDocument();
        await user.keyboard('{Escape}');

        await waitFor(() => expect(trigger).toHaveFocus());
        expect(saleApi.getSaleDetails).toHaveBeenCalledTimes(1);
        expect(saleApi.createSale).not.toHaveBeenCalled();
        expect(saleApi.printReceipt).not.toHaveBeenCalled();
    });

    it('prevents duplicate clicks and preserves the sale reference through pending and success', async () => {
        const printRequest = deferred();
        const browserPrint = vi.spyOn(window, 'print').mockImplementation(() => {});
        saleApi.printReceipt.mockReturnValue(printRequest.promise);
        renderSaleDetail();

        const printButton = await getReadyPrintButton();
        fireEvent.click(printButton);
        fireEvent.click(printButton);

        expect(saleApi.printReceipt).toHaveBeenCalledTimes(1);
        expect(saleApi.printReceipt).toHaveBeenCalledWith(sale.code, undefined);
        expect(screen.getByRole('button', { name: 'Mengirim ke layanan cetak...' }))
            .toBeDisabled();
        expect(screen.getByRole('status')).toHaveTextContent(`Penjualan ${ sale.code }`);
        expect(screen.getByRole('status'))
            .toHaveTextContent('Mengirim permintaan cetak terakhir');

        await act(async () => printRequest.resolve({ data: { data: true } }));

        expect(await screen.findByRole('status'))
            .toHaveTextContent('Permintaan cetak diterima oleh layanan.');
        expect(screen.getByRole('status'))
            .toHaveTextContent('Permintaan cetak terakhir diterima');
        expect(screen.getByRole('status')).toHaveTextContent(`Penjualan ${ sale.code }`);
        expect(screen.getByRole('status')).toHaveFocus();
        expect(screen.getByRole('button', { name: 'Cetak ulang struk' })).toBeEnabled();
        expect(browserPrint).not.toHaveBeenCalled();
    });

    it('shows a printer failure and retries the same sale without recreating it', async () => {
        const user = userEvent.setup();
        const printerError = Object.assign(new Error('Terjadi kesalahan.'), {
            category: 'unexpected',
            domainCode: 'printer_not_found'
        });
        saleApi.printReceipt
            .mockRejectedValueOnce(printerError)
            .mockResolvedValueOnce({ data: { data: true } });
        renderSaleDetail();

        await user.click(await getReadyPrintButton());

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent(`Penjualan ${ sale.code }`);
        expect(alert).toHaveTextContent('Layanan cetak tidak menemukan printer yang dikonfigurasi.');
        expect(alert).toHaveTextContent('Permintaan cetak terakhir gagal');
        expect(alert).toHaveFocus();

        await user.click(screen.getByRole('button', { name: 'Coba lagi' }));

        await waitFor(() => expect(saleApi.printReceipt).toHaveBeenCalledTimes(2));
        expect(saleApi.printReceipt).toHaveBeenNthCalledWith(1, sale.code, undefined);
        expect(saleApi.printReceipt).toHaveBeenNthCalledWith(2, sale.code, undefined);
        expect(await screen.findByRole('status'))
            .toHaveTextContent('Permintaan cetak diterima oleh layanan.');
        expect(saleApi.createSale).not.toHaveBeenCalled();
    });

    it('keeps the newest route details visible and prints that same sale after a stale response', async () => {
        const user = userEvent.setup();
        const firstSale = { ...sale, code: 'SALE/VIII-2026/0001' };
        const secondSale = { ...sale, code: 'SALE/VIII-2026/0002' };
        const firstDetails = deferred();
        const secondDetails = deferred();
        saleApi.getSaleDetails.mockImplementation(code => (
            code === firstSale.code ? firstDetails.promise : secondDetails.promise
        ));
        saleApi.printReceipt.mockResolvedValue({ data: { data: true } });
        render(
            <>
                <Link to={ `/sales/${ encodeURIComponent(secondSale.code) }` }>Penjualan berikutnya</Link>
                <Routes>
                    <Route path="/sales/:code" element={ <SaleDetail /> } />
                </Routes>
            </>,
            { route: `/sales/${ encodeURIComponent(firstSale.code) }` }
        );

        await waitFor(() => expect(saleApi.getSaleDetails).toHaveBeenCalledTimes(1));
        await user.click(screen.getByRole('link', { name: 'Penjualan berikutnya' }));
        await waitFor(() => expect(saleApi.getSaleDetails).toHaveBeenCalledTimes(2));
        expect(saleApi.getSaleDetails.mock.calls[0][1].signal.aborted).toBe(true);

        await act(async () => secondDetails.resolve({ data: { data: secondSale } }));
        expect(await screen.findAllByText(secondSale.code)).not.toHaveLength(0);

        await act(async () => firstDetails.resolve({ data: { data: firstSale } }));
        expect(screen.getAllByText(secondSale.code)).not.toHaveLength(0);
        expect(screen.queryAllByText(firstSale.code)).toHaveLength(0);

        await user.click(await getReadyPrintButton());
        expect(saleApi.printReceipt).toHaveBeenCalledWith(secondSale.code, undefined);
    });

    it('clears a previous detail error when the route changes to a valid sale', async () => {
        const user = userEvent.setup();
        const nextSale = { ...sale, code: 'SALE/VIII-2026/0002' };
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        saleApi.getSaleDetails
            .mockRejectedValueOnce(new Error('Detail penjualan gagal dimuat.'))
            .mockResolvedValueOnce({ data: { data: nextSale } });
        render(
            <>
                <Link to={ `/sales/${ encodeURIComponent(nextSale.code) }` }>Buka penjualan valid</Link>
                <Routes>
                    <Route path="/sales/:code" element={ <SaleDetail /> } />
                </Routes>
            </>,
            { route: `/sales/${ encodeURIComponent(sale.code) }` }
        );

        expect(await screen.findByRole('alert')).toHaveTextContent('Detail penjualan gagal dimuat.');
        await user.click(screen.getByRole('link', { name: 'Buka penjualan valid' }));

        expect(await screen.findAllByText(nextSale.code)).not.toHaveLength(0);
        expect(screen.queryByText('Detail penjualan gagal dimuat.')).not.toBeInTheDocument();
        consoleError.mockRestore();
    });

    it('ignores a print completion after navigating to another sale', async () => {
        const user = userEvent.setup();
        const nextSale = { ...sale, code: 'SALE/VIII-2026/0002' };
        const printRequest = deferred();
        saleApi.getSaleDetails.mockImplementation(code => Promise.resolve({
            data: { data: code === sale.code ? sale : nextSale }
        }));
        saleApi.printReceipt.mockReturnValue(printRequest.promise);
        render(
            <>
                <Link to={ `/sales/${ encodeURIComponent(nextSale.code) }` }>Pindah penjualan</Link>
                <Routes>
                    <Route path="/sales/:code" element={ <SaleDetail /> } />
                </Routes>
            </>,
            { route: `/sales/${ encodeURIComponent(sale.code) }` }
        );

        await user.click(await getReadyPrintButton());
        expect(screen.getByRole('status')).toHaveTextContent(`Penjualan ${ sale.code }`);
        await user.click(screen.getByRole('link', { name: 'Pindah penjualan' }));
        expect(await screen.findAllByText(nextSale.code)).not.toHaveLength(0);

        await act(async () => printRequest.resolve({ data: { data: true } }));

        expect(screen.queryByText(/Permintaan cetak diterima oleh layanan\./))
            .not.toBeInTheDocument();
        expect(screen.queryByText(`Penjualan ${ sale.code }.`)).not.toBeInTheDocument();
    });

    it('does not crash when React Router receives a malformed encoded reference', async () => {
        const malformedSale = { ...sale, code: 'SALE%' };
        const consoleWarning = vi.spyOn(console, 'warn').mockImplementation(() => {});
        saleApi.getSaleDetails.mockResolvedValue({ data: { data: malformedSale } });

        renderSaleDetail(malformedSale);

        expect(await screen.findAllByText(malformedSale.code)).not.toHaveLength(0);
        expect(await getReadyPrintButton()).toBeEnabled();
        consoleWarning.mockRestore();
    });

    it('warns that a network failure may have an uncertain physical print outcome', async () => {
        const user = userEvent.setup();
        saleApi.printReceipt.mockRejectedValue(Object.assign(new Error('Gagal terhubung.'), {
            category: 'network'
        }));
        renderSaleDetail();

        await user.click(await getReadyPrintButton());

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Status permintaan cetak tidak dapat dipastikan'
        );
        expect(screen.getByRole('alert')).toHaveTextContent(
            'Periksa printer sebelum mencoba lagi.'
        );
    });

    it('gives detail-specific recovery when the sale cannot be found for printing', async () => {
        const user = userEvent.setup();
        saleApi.printReceipt.mockRejectedValue(Object.assign(new Error('Tidak ditemukan.'), {
            category: 'not_found',
            domainCode: 'sale_not_found'
        }));
        renderSaleDetail();

        await user.click(await getReadyPrintButton());

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent(
            'Layanan cetak tidak menemukan penjualan ini sehingga permintaan belum dapat diproses.'
        );
        expect(alert).toHaveTextContent('Muat ulang halaman sebelum mencoba lagi.');
    });

    it('shows a controlled failure when the backend does not acknowledge printing', async () => {
        const user = userEvent.setup();
        saleApi.printReceipt.mockResolvedValue({ data: { data: false } });
        renderSaleDetail();

        await user.click(await getReadyPrintButton());

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Layanan cetak tidak mengonfirmasi permintaan. Penjualan tidak diubah'
        );
    });
});
