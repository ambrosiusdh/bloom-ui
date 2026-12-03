export const API_DOMAIN_ERROR_CODE = Object.freeze({
    ITEM_SKU_ALREADY_EXISTS: 'item_sku_already_exists',
    ITEM_CATEGORY_ALREADY_EXISTS: 'item_category_already_exists',
    PRINTER_NOT_FOUND: 'printer_not_found',
    SALE_NOT_FOUND: 'sale_not_found',
    SALE_INSUFFICIENT_STOCK: 'sale_insufficient_stock',
    SALE_PAID_LESS_THAN_TOTAL: 'sale_paid_less_than_total',
    SALE_QRIS_PAYMENT_MISMATCH: 'sale_qris_payment_mismatch',
    CASH_SESSION_CONFLICT: 'cash_session_conflict',
    CHECKOUT_IDEMPOTENCY_CONFLICT: 'checkout_idempotency_conflict',
    GOODS_RECEIPT_IDEMPOTENCY_CONFLICT: 'goods_receipt_idempotency_conflict',
    GOODS_RECEIPT_HAS_PAYMENTS: 'goods_receipt_has_payments',
    GOODS_RECEIPT_INSUFFICIENT_STOCK: 'goods_receipt_insufficient_stock',
    GOODS_RECEIPT_NOT_FOUND: 'goods_receipt_not_found',
    GOODS_RECEIPT_CODE_INVALID: 'goods_receipt_code_invalid',
    GOODS_RECEIPT_CODE_ALREADY_EXISTS: 'goods_receipt_code_already_exists',
    GOODS_RECEIPT_SUBMISSION_NOT_FOUND: 'goods_receipt_submission_not_found',
    SUPPLIER_NOT_FOUND: 'supplier_not_found',
    EXPENSE_IDEMPOTENCY_CONFLICT: 'expense_idempotency_conflict',
    STOCK_TRANSFER_IDEMPOTENCY_CONFLICT: 'stock_transfer_idempotency_conflict',
    SUPPLIER_PAYMENT_CONFLICT: 'supplier_payment_conflict',
    SUPPLIER_PAYMENT_AMOUNT_INVALID: 'supplier_payment_amount_invalid',
    SUPPLIER_PAYMENT_AMOUNT_EXCEEDS_OUTSTANDING: 'supplier_payment_amount_exceeds_outstanding',
    SUPPLIER_PAYMENT_IDEMPOTENCY_CONFLICT: 'supplier_payment_idempotency_conflict'
});

const STRUCTURED_DOMAIN_CODES = new Set([
    API_DOMAIN_ERROR_CODE.SALE_INSUFFICIENT_STOCK,
    API_DOMAIN_ERROR_CODE.SALE_PAID_LESS_THAN_TOTAL,
    API_DOMAIN_ERROR_CODE.SALE_QRIS_PAYMENT_MISMATCH
]);

const DOMAIN_ERROR_TYPES = Object.freeze({
    ExpenseIdempotencyConflictException: API_DOMAIN_ERROR_CODE.EXPENSE_IDEMPOTENCY_CONFLICT,
    IdempotencyConflictException: API_DOMAIN_ERROR_CODE.STOCK_TRANSFER_IDEMPOTENCY_CONFLICT,
    SupplierPaymentConflictException: API_DOMAIN_ERROR_CODE.SUPPLIER_PAYMENT_CONFLICT,
    SupplierPaymentIdempotencyConflictException: API_DOMAIN_ERROR_CODE.SUPPLIER_PAYMENT_IDEMPOTENCY_CONFLICT,
    GoodsReceiptIdempotencyConflictException: API_DOMAIN_ERROR_CODE.GOODS_RECEIPT_IDEMPOTENCY_CONFLICT,
    CashSessionConflictException: API_DOMAIN_ERROR_CODE.CASH_SESSION_CONFLICT,
    CheckoutIdempotencyConflictException: API_DOMAIN_ERROR_CODE.CHECKOUT_IDEMPOTENCY_CONFLICT
});

const LEGACY_DOMAIN_ERRORS = Object.freeze({
    '400:ResponseStatusException:Item Category already exists': API_DOMAIN_ERROR_CODE.ITEM_CATEGORY_ALREADY_EXISTS,
    '404:ResponseStatusException:Transaksi tidak ditemukan': API_DOMAIN_ERROR_CODE.SALE_NOT_FOUND,
    '500:ResponseStatusException:Printer tidak ditemukan': API_DOMAIN_ERROR_CODE.PRINTER_NOT_FOUND
});

export const getLegacyDomainErrorCode = (status, data) => {
    if ((status === 400 && data?.validationCode === API_DOMAIN_ERROR_CODE.SUPPLIER_PAYMENT_AMOUNT_INVALID)
        || (status === 409
            && data?.validationCode === API_DOMAIN_ERROR_CODE.SUPPLIER_PAYMENT_AMOUNT_EXCEEDS_OUTSTANDING)) {
        return data.validationCode;
    }

    if ((status === 400 && data?.code === API_DOMAIN_ERROR_CODE.GOODS_RECEIPT_CODE_INVALID)
        || (status === 409 && data?.code === API_DOMAIN_ERROR_CODE.GOODS_RECEIPT_CODE_ALREADY_EXISTS)
        || (status === 404 && data?.code === API_DOMAIN_ERROR_CODE.GOODS_RECEIPT_SUBMISSION_NOT_FOUND)) {
        return data.code;
    }

    if (status === 404 && (data?.code === API_DOMAIN_ERROR_CODE.GOODS_RECEIPT_NOT_FOUND
        || data?.code === API_DOMAIN_ERROR_CODE.SUPPLIER_NOT_FOUND)) {
        return data.code;
    }

    if (status === 409 && (data?.code === API_DOMAIN_ERROR_CODE.GOODS_RECEIPT_HAS_PAYMENTS
        || data?.code === API_DOMAIN_ERROR_CODE.GOODS_RECEIPT_INSUFFICIENT_STOCK)) {
        return data.code;
    }

    if (status === 409 && data?.code === API_DOMAIN_ERROR_CODE.ITEM_SKU_ALREADY_EXISTS) {
        return API_DOMAIN_ERROR_CODE.ITEM_SKU_ALREADY_EXISTS;
    }

    if (typeof data?.code === 'string' && STRUCTURED_DOMAIN_CODES.has(data.code)) {
        return data.code;
    }

    if (status === 409 && DOMAIN_ERROR_TYPES[data?.errorType]) {
        return DOMAIN_ERROR_TYPES[data.errorType];
    }

    const key = `${ status }:${ data?.errorType }:${ data?.message }`;
    return LEGACY_DOMAIN_ERRORS[key] || null;
};
