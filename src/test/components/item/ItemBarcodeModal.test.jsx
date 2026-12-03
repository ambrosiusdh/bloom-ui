import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import itemApi from '@api/item.js';
import ItemBarcodeModal from '@components/item/ItemBarcodeModal.jsx';
import { downloadBarcodePdf } from '@utils/barcode-pdf.js';
import { render, screen } from '@/test/render.jsx';

vi.mock('@api/item.js', () => ({ default: { downloadBarcode: vi.fn() } }));
vi.mock('@utils/barcode-pdf.js', () => ({ downloadBarcodePdf: vi.fn() }));

afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
});

it('retries the one-label download and leaves preview and printing available', async () => {
    const pdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const openWindow = vi.spyOn(window, 'open').mockImplementation(() => null);
    itemApi.downloadBarcode.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: pdf });
    const user = userEvent.setup();
    render(<ItemBarcodeModal
        itemData={ {
            sku: 'QA1109-S2-W',
            name: 'QA Whole'
        } }
        onClose={ vi.fn() }
    />);

    const download = screen.getByRole('button', { name: 'Unduh PDF' });
    await user.click(download);
    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent('PDF barcode gagal diunduh');
    expect(error).toHaveFocus();
    expect(downloadBarcodePdf).not.toHaveBeenCalled();

    await user.click(download);
    expect(await screen.findByRole('status')).toHaveTextContent('PDF barcode diunduh');
    expect(itemApi.downloadBarcode).toHaveBeenNthCalledWith(2, 'QA1109-S2-W', { signal: expect.any(AbortSignal) });
    expect(downloadBarcodePdf).toHaveBeenCalledExactlyOnceWith(pdf, 'barcode-QA1109-S2-W.pdf');
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('QA Whole · QA1109-S2-W');
    expect(screen.getByRole('button', { name: 'Cetak', exact: true })).toBeEnabled();
    expect(openWindow).not.toHaveBeenCalled();
});
