import { API_DOMAIN_ERROR_CODE } from '@api/error-contract.js';
import {
    formatRupiah,
    readWholeRupiah,
    toRupiahRequestAmount,
    validateMoney
} from '@utils/money-utils.js';

export const SUPPLIER_PAYMENT_METHODS = {
    BANK_TRANSFER: 'Transfer bank',
    QRIS: 'QRIS',
    CASH: 'Tunai (CASH)'
};

export const paymentRequest = (draft, paidAt) => ({
    amount: toRupiahRequestAmount(draft.amount),
    paymentMethod: draft.paymentMethod,
    paidAt,
    reference: draft.reference?.trim() || null,
    note: draft.note?.trim() || null
});

export const validatePayment = draft => validateMoney(draft.amount, 'Nominal pembayaran', { positive: true })
    || (!Object.hasOwn(SUPPLIER_PAYMENT_METHODS, draft.paymentMethod) ? 'Pilih metode pembayaran.' : '')
    || (draft.reference?.trim().length > 255 || draft.note?.trim().length > 255
        ? 'Referensi dan catatan maksimal 255 karakter.' : '');

export const getPaymentAmountError = (error, field) => {
    if (error.field !== field) return '';

    if (error.domainCode === API_DOMAIN_ERROR_CODE.SUPPLIER_PAYMENT_AMOUNT_INVALID) {
        return 'Masukkan nominal pembayaran dalam rupiah utuh yang lebih dari nol.';
    }
    if (error.domainCode === API_DOMAIN_ERROR_CODE.SUPPLIER_PAYMENT_AMOUNT_EXCEEDS_OUTSTANDING) {
        if (readWholeRupiah(error.maximumAmount) === null) {
            return 'Nominal pembayaran melebihi sisa tagihan.';
        }
        return `Nominal pembayaran melebihi batas dari server, ${ formatRupiah(error.maximumAmount) }.`;
    }
    return '';
};
