import { Route, Routes, useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { normalizeApiError } from '@api/index.js';
import ItemCreate from '@pages/item/ItemCreate.jsx';
import useItemCategoryStore from '@stores/modules/item-category.js';
import useItemStore from '@stores/modules/item.js';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor
} from '@/test/render.jsx';

const itemApi = vi.hoisted(() => ({
    createItem: vi.fn(),
    deactivateItem: vi.fn(),
    getItemAuditLog: vi.fn(),
    getItemDetails: vi.fn(),
    getItemList: vi.fn(),
    updateItem: vi.fn()
}));

const itemCategoryApi = vi.hoisted(() => ({
    createItemCategory: vi.fn(),
    deactivateItemCategory: vi.fn(),
    getItemCategoriesItemCount: vi.fn(),
    getItemCategoryDetails: vi.fn(),
    getItemCategoryList: vi.fn(),
    updateItemCategory: vi.fn()
}));

vi.mock('@api/item.js', () => ({ default: itemApi }));
vi.mock('@api/item-category.js', () => ({ default: itemCategoryApi }));

const categoriesResponse = content => ({
    data: {
        data: {
            content,
            totalElements: content.length,
            totalPages: content.length ? 1 : 0
        }
    }
});

const deferred = () => {
    let reject;
    let resolve;
    const promise = new Promise((resolvePromise, rejectPromise) => {
        reject = rejectPromise;
        resolve = resolvePromise;
    });
    return { promise, reject, resolve };
};

const LocationDisplay = () => {
    const location = useLocation();
    return <div data-testid="location">{ location.pathname }{ location.search }</div>;
};

const selectCategory = async user => {
    const categorySelect = screen.getByRole('combobox', { name: 'Kategori barang' });
    await waitFor(() => expect(categorySelect).toBeEnabled());
    await user.click(categorySelect);
    await user.click(screen.getByRole('option', { name: '[KAIN] Kain' }));
};

const fillRequiredFields = async user => {
    fireEvent.change(screen.getByLabelText('Nama barang'), {
        target: { value: 'Kain katun' }
    });
    await selectCategory(user);
    fireEvent.change(screen.getByLabelText('Harga jual'), {
        target: { value: '15000,0000' }
    });
};

describe('ItemCreate', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useItemStore.setState({ itemDetails: {}, itemList: [], itemPaging: {} });
        useItemCategoryStore.setState({
            itemCategoryDetails: {},
            itemCategoryList: [],
            itemCategoryPaging: {}
        });
        itemCategoryApi.getItemCategoryList.mockResolvedValue(categoriesResponse([
            { code: 'KAIN', name: 'Kain' }
        ]));
    });

    it('shows category loading and empty recovery states', async () => {
        const request = deferred();
        itemCategoryApi.getItemCategoryList.mockReturnValue(request.promise);
        render(<ItemCreate />, { route: '/items/new' });

        expect(await screen.findByRole('status')).toHaveTextContent('Memuat kategori aktif...');
        await act(async () => request.resolve(categoriesResponse([])));

        expect(await screen.findByText('Belum ada kategori aktif. Barang belum dapat dibuat.'))
            .toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Buat kategori' })).toBeInTheDocument();
    });

    it('aborts category loading and ignores its response after unmount', async () => {
        const request = deferred();
        itemCategoryApi.getItemCategoryList.mockReturnValue(request.promise);
        const { unmount } = render(<ItemCreate />, { route: '/items/new' });

        await waitFor(() => expect(itemCategoryApi.getItemCategoryList).toHaveBeenCalled());
        const requestSignal = itemCategoryApi.getItemCategoryList.mock.calls[0][0].signal;
        expect(requestSignal.aborted).toBe(false);

        unmount();
        expect(requestSignal.aborted).toBe(true);
        await act(async () => request.resolve(categoriesResponse([
            { code: 'TERLAMBAT', name: 'Respons terlambat' }
        ])));

        expect(useItemCategoryStore.getState().itemCategoryList).toEqual([]);
    });

    it('focuses a category load error and retries it', async () => {
        const user = userEvent.setup();
        itemCategoryApi.getItemCategoryList
            .mockRejectedValueOnce(new Error('Kategori gagal dimuat.'))
            .mockResolvedValueOnce(categoriesResponse([{ code: 'KAIN', name: 'Kain' }]));
        render(<ItemCreate />, { route: '/items/new' });

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('Kategori gagal dimuat.');
        await waitFor(() => expect(alert).toHaveFocus());
        await user.click(screen.getByRole('button', { name: 'Coba lagi' }));

        await waitFor(() => expect(itemCategoryApi.getItemCategoryList).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.queryByText('Kategori gagal dimuat.')).not.toBeInTheDocument());
    });

    it('validates required and whole-unit opening fields and focuses the first error', async () => {
        const user = userEvent.setup();
        render(<ItemCreate />, { route: '/items/new' });

        expect(screen.getByRole('heading', { name: 'Identitas dan penjualan' }))
            .toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Aturan jumlah' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Stok awal' })).toBeInTheDocument();
        expect(screen.getByText('Gunakan jumlah utuh tanpa angka pecahan.'))
            .toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Tambah barang' }));
        expect(screen.getByLabelText('Nama barang')).toHaveFocus();
        expect(screen.getByRole('alert')).toHaveTextContent('Periksa data barang');
        expect(screen.getByText('Nama barang wajib diisi.')).toBeInTheDocument();
        expect(screen.getByText('Kategori barang wajib dipilih.')).toBeInTheDocument();
        expect(screen.getByText('Harga jual wajib diisi.')).toBeInTheDocument();

        await fillRequiredFields(user);
        fireEvent.change(screen.getByLabelText('Saldo awal Toko (STORE)'), {
            target: { value: '1,5' }
        });
        await user.click(screen.getByRole('button', { name: 'Tambah barang' }));

        expect(screen.getByText('Barang satuan utuh hanya menerima jumlah tanpa pecahan.'))
            .toBeInTheDocument();
        expect(screen.getByLabelText('Saldo awal Toko (STORE)')).toHaveFocus();
        expect(itemApi.createItem).not.toHaveBeenCalled();

        await user.click(screen.getByRole('checkbox', { name: 'Izinkan jumlah pecahan' }));
        fireEvent.change(screen.getByLabelText('Saldo awal Toko (STORE)'), {
            target: { value: '1,25000' }
        });
        await user.click(screen.getByRole('button', { name: 'Tambah barang' }));
        expect(screen.getByText('Maksimal 4 angka di belakang tanda desimal.'))
            .toBeInTheDocument();
        expect(itemApi.createItem).not.toHaveBeenCalled();
    });

    it('submits numeric rupiah and exact quantity strings atomically and blocks duplicate clicks while pending', async () => {
        const user = userEvent.setup();
        const createRequest = deferred();
        itemApi.createItem.mockReturnValue(createRequest.promise);
        render(<ItemCreate />, { route: '/items/new' });

        await fillRequiredFields(user);
        await user.click(screen.getByRole('combobox', { name: 'Satuan dasar (UOM)' }));
        await user.click(screen.getByRole('option', { name: 'Meter' }));
        await user.click(screen.getByRole('checkbox', { name: 'Izinkan jumlah pecahan' }));
        fireEvent.change(screen.getByLabelText('Saldo awal Toko (STORE)'), {
            target: { value: '1,2500' }
        });
        fireEvent.change(screen.getByLabelText('Saldo awal Gudang (WAREHOUSE)'), {
            target: { value: '2.0001' }
        });
        await user.dblClick(screen.getByRole('button', { name: 'Tambah barang' }));

        expect(itemApi.createItem).toHaveBeenCalledTimes(1);
        expect(itemApi.createItem).toHaveBeenCalledWith({
            data: {
                name: 'Kain katun',
                categoryCode: 'KAIN',
                description: '',
                price: 15000,
                baseUnitOfMeasure: 'METER',
                fractionalQuantityAllowed: true,
                stockStore: '1.2500',
                stockWarehouse: '2.0001'
            }
        }, undefined);
        expect(screen.getByRole('button', { name: /Menyimpan/ })).toBeDisabled();
        expect(screen.getByLabelText('Nama barang')).toBeDisabled();

        await act(async () => createRequest.reject(Object.assign(new Error('Data berkonflik.'), {
            category: 'conflict',
            validationErrors: []
        })));
    });

    it('rejects fractional and 16-digit prices, then submits the exact 15-digit maximum', async () => {
        const user = userEvent.setup();
        const createRequest = deferred();
        itemApi.createItem.mockReturnValue(createRequest.promise);
        render(<ItemCreate />, { route: '/items/new' });
        await fillRequiredFields(user);
        const price = screen.getByLabelText('Harga jual');
        const submit = screen.getByRole('button', { name: 'Tambah barang' });

        await user.clear(price);
        await user.type(price, '12500.01');
        await user.click(submit);
        expect(price).toHaveAccessibleDescription(/tanpa pecahan/);
        await user.clear(price);
        await user.type(price, '1000000000000000');
        await user.click(submit);
        expect(price).toHaveAccessibleDescription(/Nominal maksimal/);
        expect(itemApi.createItem).not.toHaveBeenCalled();

        await user.clear(price);
        await user.type(price, '999999999999999.00');
        await user.click(submit);
        expect(itemApi.createItem.mock.calls[0][0].data.price).toBe(999999999999999);
        await act(async () => createRequest.reject(new Error('Selesai')));
    });

    it('preserves all input and focuses an accessible generic conflict without blaming SKU', async () => {
        const user = userEvent.setup();
        itemApi.createItem.mockRejectedValue(Object.assign(new Error('Data telah berubah.'), {
            category: 'conflict',
            validationErrors: []
        }));
        render(<ItemCreate />, { route: '/items/new' });

        await fillRequiredFields(user);
        await user.click(screen.getByLabelText('Buat SKU otomatis'));
        await waitFor(() => expect(screen.getByLabelText('Kode barang (SKU)')).toHaveFocus());
        fireEvent.change(screen.getByLabelText('Kode barang (SKU)'), {
            target: { value: 'KAIN-MANUAL' }
        });
        fireEvent.change(screen.getByLabelText('Deskripsi barang (opsional)'), {
            target: { value: 'Input tetap ada' }
        });
        await user.click(screen.getByRole('button', { name: 'Tambah barang' }));

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('datanya berkonflik dengan data terbaru');
        expect(alert).toHaveTextContent('Nilai yang sudah Anda isi tetap dipertahankan');
        await waitFor(() => expect(alert).toHaveFocus());
        expect(screen.getByLabelText('Nama barang')).toHaveValue('Kain katun');
        expect(screen.getByLabelText('Kode barang (SKU)')).toHaveValue('KAIN-MANUAL');
        expect(screen.queryByText(/sudah digunakan/)).not.toBeInTheDocument();
        expect(screen.getByLabelText('Kode barang (SKU)')).not.toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByLabelText('Deskripsi barang (opsional)')).toHaveValue('Input tetap ada');
    });

    it('focuses the duplicate SKU inline, preserves opening strings, and submits only after correction', async () => {
        const user = userEvent.setup();
        const request = deferred();
        itemApi.createItem.mockReturnValueOnce(request.promise).mockResolvedValueOnce({
            data: { data: { sku: 'QA1106-SKU-UNIQUE' } }
        });
        render(
            <Routes>
                <Route path="/items/new" element={ <ItemCreate /> } />
                <Route path="/items" element={ <LocationDisplay /> } />
            </Routes>,
            { route: '/items/new' }
        );

        await fillRequiredFields(user);
        await user.click(screen.getByLabelText('Buat SKU otomatis'));
        fireEvent.change(screen.getByLabelText('Kode barang (SKU)'), {
            target: { value: ' QA1106-K7-A ' }
        });
        fireEvent.change(screen.getByLabelText('Deskripsi barang (opsional)'), {
            target: { value: 'Tetap dipertahankan' }
        });
        await user.click(screen.getByRole('combobox', { name: 'Satuan dasar (UOM)' }));
        await user.click(screen.getByRole('option', { name: 'Meter' }));
        await user.click(screen.getByLabelText('Izinkan jumlah pecahan'));
        fireEvent.change(screen.getByLabelText('Saldo awal Toko (STORE)'), {
            target: { value: '1,2500' }
        });
        fireEvent.change(screen.getByLabelText('Saldo awal Gudang (WAREHOUSE)'), {
            target: { value: '2.0001' }
        });
        await user.dblClick(screen.getByRole('button', { name: 'Tambah barang' }));
        expect(itemApi.createItem).toHaveBeenCalledTimes(1);
        expect(screen.getByLabelText('Kode barang (SKU)')).toBeDisabled();

        await act(async () => request.reject(normalizeApiError({
            response: {
                status: 409,
                data: {
                    code: 'item_sku_already_exists',
                    errorType: 'ItemSkuAlreadyExistsException',
                    field: 'sku',
                    rejectedValue: 'QA1106-K7-A'
                }
            }
        })));

        const skuInput = screen.getByLabelText('Kode barang (SKU)');
        await waitFor(() => expect(skuInput).toHaveFocus());
        expect(skuInput).toHaveAttribute('aria-invalid', 'true');
        expect(skuInput).toHaveAccessibleDescription(
            'SKU [QA1106-K7-A] sudah digunakan. Gunakan SKU lain.'
        );
        expect(skuInput).toHaveValue(' QA1106-K7-A ');
        expect(screen.getByLabelText('Nama barang')).toHaveValue('Kain katun');
        expect(screen.getByRole('combobox', { name: 'Kategori barang' })).toHaveTextContent('[KAIN] Kain');
        expect(screen.getByLabelText('Harga jual')).toHaveValue('15000,0000');
        expect(screen.getByLabelText('Deskripsi barang (opsional)')).toHaveValue('Tetap dipertahankan');
        expect(screen.getByRole('combobox', { name: 'Satuan dasar (UOM)' })).toHaveTextContent('Meter');
        expect(screen.getByLabelText('Izinkan jumlah pecahan')).toBeChecked();
        expect(screen.getByLabelText('Saldo awal Toko (STORE)')).toHaveValue('1,2500');
        expect(screen.getByLabelText('Saldo awal Gudang (WAREHOUSE)')).toHaveValue('2.0001');
        expect(screen.getByRole('button', { name: 'Tambah barang' })).toBeEnabled();
        expect(screen.queryByTestId('location')).not.toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(itemApi.createItem).toHaveBeenCalledTimes(1);

        await user.clear(skuInput);
        await user.type(skuInput, 'QA1106-SKU-UNIQUE');
        expect(screen.queryByText(/sudah digunakan/)).not.toBeInTheDocument();
        await user.keyboard('{Enter}');

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('QA1106-SKU-UNIQUE'));
        expect(itemApi.createItem).toHaveBeenCalledTimes(2);
        expect(itemApi.createItem.mock.lastCall[0].data).toMatchObject({
            sku: 'QA1106-SKU-UNIQUE',
            stockStore: '1.2500',
            stockWarehouse: '2.0001'
        });
    });

    it('maps backend field validation without losing input and focuses that field', async () => {
        const user = userEvent.setup();
        itemApi.createItem.mockRejectedValue(Object.assign(new Error('Masukan tidak valid.'), {
            category: 'validation',
            validationErrors: [{ field: 'stockStore', message: 'Jumlah stok tidak valid.' }]
        }));
        render(<ItemCreate />, { route: '/items/new' });

        await fillRequiredFields(user);
        fireEvent.change(screen.getByLabelText('Saldo awal Toko (STORE)'), {
            target: { value: '2' }
        });
        await user.click(screen.getByRole('button', { name: 'Tambah barang' }));

        expect(await screen.findByText('Jumlah stok tidak valid.')).toBeInTheDocument();
        await waitFor(() => expect(screen.getByLabelText('Saldo awal Toko (STORE)')).toHaveFocus());
        expect(screen.getByLabelText('Saldo awal Toko (STORE)')).toHaveValue('2');
    });

    it('navigates with the backend-confirmed SKU after success', async () => {
        const user = userEvent.setup();
        itemApi.createItem.mockResolvedValue({
            data: { data: { sku: 'KAIN-00042' } }
        });
        render(
            <Routes>
                <Route path="/items/new" element={ <ItemCreate /> } />
                <Route path="/items" element={ <LocationDisplay /> } />
            </Routes>,
            { route: '/items/new' }
        );

        await fillRequiredFields(user);
        await user.click(screen.getByRole('button', { name: 'Tambah barang' }));

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/items?'));
        expect(screen.getByTestId('location')).toHaveTextContent('KAIN-00042');
        expect(itemApi.createItem.mock.lastCall[0].data).not.toHaveProperty('stockStore');
        expect(itemApi.createItem.mock.lastCall[0].data).not.toHaveProperty('stockWarehouse');
    });
});
