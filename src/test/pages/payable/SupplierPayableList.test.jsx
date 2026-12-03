import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import goodsReceiptApi from '@api/goods-receipt.js';
import supplierApi from '@api/supplier.js';
import SupplierPayableList from '@pages/payable/SupplierPayableList.jsx';
import useGoodsReceiptStore from '@stores/modules/goods-receipt.js';
import { formatDate } from '@utils/date-utils.js';
import { act, render, screen, waitFor } from '@/test/render.jsx';

vi.mock('@api/goods-receipt.js', () => ({ default: {
    getGoodsReceiptList: vi.fn(),
    getGoodsReceiptDetails: vi.fn(),
    createGoodsReceipt: vi.fn()
} }));

vi.mock('@api/supplier.js', () => ({ default: {
    getSupplierOutstandingBalance: vi.fn()
} }));

const receipts = [
    {
        code: 'GR/IX-2026/0001', supplierCode: 'SUP-001', supplierName: 'Nusantara Tekstil',
        totalAmount: '100000.0000', paidAmount: '0.0000', outstandingAmount: '100000.0000',
        paymentStatus: 'UNPAID', status: 'POSTED', receivedDate: '2026-09-01T03:00:00Z',
        createdBy: 'admin'
    },
    {
        code: 'GR/IX-2026/0002', supplierCode: 'SUP-002', supplierName: 'Maju Bersama',
        totalAmount: '90000.0000', paidAmount: '40000.0000', outstandingAmount: '50000.0000',
        paymentStatus: 'PARTIALLY_PAID', status: 'POSTED', receivedDate: '2026-09-02T03:00:00Z',
        createdBy: 'admin'
    },
    {
        code: 'GR/IX-2026/0003', supplierCode: 'SUP-003', supplierName: 'Lunas Jaya',
        totalAmount: '25000.0000', paidAmount: '25000.0000', outstandingAmount: '0.0000',
        paymentStatus: 'PAID', status: 'POSTED', receivedDate: '2026-09-03T03:00:00Z',
        createdBy: 'admin'
    }
];

const response = (
    content = [],
    totalPages = content.length ? 1 : 0,
    totalElements = content.length
) => ({
    data: {
        data: {
            content,
            totalPages,
            totalElements
        }
    }
});

const deferred = () => {
    let reject;
    const promise = new Promise((_, rejectPromise) => {
        reject = rejectPromise;
    });
    return { promise, reject };
};

describe('SupplierPayableList FE-27 read workflow', () => {
    it('uses the backend exact-code filter for a custom-code payable drill-down', async () => {
        const code = 'Vendor/2026/+%?#';
        goodsReceiptApi.getGoodsReceiptList.mockResolvedValue(response([{
            ...receipts[0],
            code
        }]));
        render(<SupplierPayableList />, {
            route: '/payables?key=exactCode&q=Vendor%2F2026%2F%2B%25%3F%23'
        });

        expect(await screen.findByRole('link', { name: `Buka detail utang ${ code }` }))
            .toHaveAttribute('href', '/goods-receipts/Vendor%2F2026%2F%2B%25%3F%23');
        expect(goodsReceiptApi.getGoodsReceiptList).toHaveBeenCalledWith({
            page: 1,
            size: 10,
            sort: 'createdAt,id,desc',
            exactCode: code
        }, expect.any(Object), { useLoader: false });
    });

    beforeEach(() => {
        vi.clearAllMocks();
        useGoodsReceiptStore.setState({
            goodsReceiptList: [],
            goodsReceiptPaging: {},
            goodsReceiptListStatus: 'idle',
            goodsReceiptListError: null
        });
    });

    it('renders server amounts/statuses and detail links from one paged request', async () => {
        goodsReceiptApi.getGoodsReceiptList.mockResolvedValue(response(receipts, 3, 30));
        render(<SupplierPayableList />, {
            route: '/payables?key=supplierName&q=Nusantara&page=2&size=25'
        });

        expect(await screen.findByRole('link', { name: 'Nusantara Tekstil' }))
            .toHaveAttribute('href', '/suppliers/SUP-001');
        expect(screen.getByRole('link', { name: 'Buka detail utang GR/IX-2026/0001' }))
            .toHaveAttribute('href', '/goods-receipts/GR%2FIX-2026%2F0001');
        expect(screen.getByLabelText('Status pembayaran: Belum dibayar')).toBeInTheDocument();
        expect(screen.getByLabelText('Status pembayaran: Dibayar sebagian')).toBeInTheDocument();
        expect(screen.getByLabelText('Status pembayaran: Lunas')).toBeInTheDocument();
        expect(screen.queryByText('Kode pemasok')).not.toBeInTheDocument();
        expect(screen.getByText('Sisa: Rp 100.000')).toBeInTheDocument();
        expect(screen.getByText('Sisa: Rp 50.000')).toBeInTheDocument();
        expect(screen.getByText('Sisa: Rp 0')).toBeInTheDocument();
        expect(screen.getByText(`Diterima ${ formatDate(receipts[0].receivedDate) }`)).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: /^Buka detail utang / })
            .map(link => link.getAttribute('aria-label'))).toEqual([
            'Buka detail utang GR/IX-2026/0001',
            'Buka detail utang GR/IX-2026/0002',
            'Buka detail utang GR/IX-2026/0003'
        ]);

        expect(goodsReceiptApi.getGoodsReceiptList).toHaveBeenCalledTimes(1);
        expect(goodsReceiptApi.getGoodsReceiptList).toHaveBeenCalledWith(
            {
                page: 2,
                size: 25,
                sort: 'createdAt,id,desc',
                supplierName: 'Nusantara'
            },
            { signal: expect.any(AbortSignal) },
            { useLoader: false }
        );
        expect(goodsReceiptApi.getGoodsReceiptDetails).not.toHaveBeenCalled();
        expect(supplierApi.getSupplierOutstandingBalance).not.toHaveBeenCalled();
    });

    it('announces loading, retries the same request after an error, then shows empty', async () => {
        const user = userEvent.setup();
        const firstRequest = deferred();
        goodsReceiptApi.getGoodsReceiptList.mockReturnValueOnce(firstRequest.promise);
        render(<SupplierPayableList />, { route: '/payables?key=code&q=GR-404' });

        expect(screen.getByRole('status')).toHaveTextContent('Memuat utang pemasok...');
        await act(async () => firstRequest.reject(new Error('Utang gagal dimuat.')));
        expect(await screen.findByRole('alert')).toHaveTextContent('Utang gagal dimuat.');

        goodsReceiptApi.getGoodsReceiptList.mockResolvedValueOnce(response());
        await user.click(screen.getByRole('button', { name: 'Coba lagi' }));

        expect(await screen.findByText('Tidak ada penerimaan yang cocok')).toBeInTheDocument();
        await waitFor(() => expect(goodsReceiptApi.getGoodsReceiptList).toHaveBeenCalledTimes(2));
        expect(goodsReceiptApi.getGoodsReceiptList.mock.calls[1][0])
            .toEqual({
                page: 1,
                size: 10,
                sort: 'createdAt,id,desc',
                code: 'GR-404'
            });
    });

    it('keeps discovery URL-backed and exposes range and previous/next paging', async () => {
        goodsReceiptApi.getGoodsReceiptList.mockResolvedValue(response(receipts, 3, 30));
        const user = userEvent.setup();

        render(<SupplierPayableList />, {
            route: '/payables?key=code&q=GR&page=2&size=10'
        });

        expect(await screen.findByText('11–13 dari 30 penerimaan · Urutan waktu pencatatan terbaru'))
            .toBeInTheDocument();
        expect(screen.getByText('Halaman 2 dari 3')).toBeInTheDocument();
        expect(screen.getByRole('table')).toHaveClass('!block', 'xl:!table');
        expect(screen.getAllByRole('row')[1]).toHaveClass('!grid', 'xl:!table-row');

        await user.click(screen.getByRole('button', { name: 'Berikutnya' }));

        await waitFor(() => expect(goodsReceiptApi.getGoodsReceiptList).toHaveBeenLastCalledWith(
            {
                page: 3,
                size: 10,
                sort: 'createdAt,id,desc',
                code: 'GR'
            },
            { signal: expect.any(AbortSignal) },
            { useLoader: false }
        ));
    });
});
