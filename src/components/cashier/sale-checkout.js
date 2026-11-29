import {
    readWholeRupiah,
    roundRupiahLine,
    toRupiahRequestAmount,
    validateMoney
} from '@utils/money-utils.js';
import { toScaledQuantity, validateQuantity } from '@utils/quantity-utils.js';

export const SALE_CHECKOUT_RECOVERY_STORAGE_KEY = 'bloom-sale-checkout-recovery-v1';

export const PAYMENT_TYPES = Object.freeze({
    CASH: 'CASH',
    QRIS: 'QRIS'
});

export const createSaleIdempotencyKey = () => {
    const identifier = globalThis.crypto?.randomUUID?.()
        || `${ Date.now() }-${ Math.random().toString(16).slice(2) }`;
    return `sale-${ identifier }`;
};

export const validatePaidAmount = value => validateMoney(value, 'Jumlah pembayaran');

export const validateDiscountAmount = value => value.trim() ? validateMoney(value, 'Diskon') : '';

export const validateTender = (paidAmount, totalAmount, paymentType) => {
    const error = validatePaidAmount(paidAmount);
    if (error) return error;

    const paid = readWholeRupiah(paidAmount);
    const total = readWholeRupiah(totalAmount);
    if (paymentType === PAYMENT_TYPES.QRIS && paid !== total) {
        return 'Nominal QRIS harus sama dengan perkiraan total penjualan.';
    }
    if (paymentType === PAYMENT_TYPES.CASH && paid < total) {
        return 'Uang tunai diterima kurang dari perkiraan total penjualan.';
    }
    return '';
};

const saleLocation = item => item.stockLocation ?? 'STORE';

export const getAdvisorySaleEstimate = (items, discountAmount = '0') => {
    const groupedLines = new Map();
    let hasInvalidLine = false;

    for (const item of items) {
        const price = readWholeRupiah(item.price);
        if (price === null || price < 0n || validateQuantity(
            item.quantity, item.fractionalQuantityAllowed ?? true
        )) {
            hasInvalidLine = true;
            continue;
        }

        const key = JSON.stringify([item.sku, saleLocation(item)]);
        const quantity = toScaledQuantity(item.quantity);
        const existing = groupedLines.get(key);
        groupedLines.set(key, {
            price,
            quantity: (existing?.quantity ?? 0n) + quantity
        });
    }

    const lineAmounts = {};
    let subtotal = 0n;
    for (const [key, { price, quantity }] of groupedLines) {
        const lineAmount = roundRupiahLine(quantity, price);
        lineAmounts[key] = String(lineAmount);
        subtotal += lineAmount;
    }

    const discount = readWholeRupiah(discountAmount);
    const total = subtotal - (discount ?? 0n);

    return {
        lineAmounts,
        subtotalAmount: String(subtotal),
        totalAmount: String(total),
        hasInvalidLine
    };
};

export const getAdvisoryCashChange = (paidAmount, totalAmount) => {
    const paid = readWholeRupiah(paidAmount);
    const total = readWholeRupiah(totalAmount);

    if (validatePaidAmount(paidAmount) || total === null || total <= 0n || paid < total) return null;

    return String(paid - total);
};

export const getAdvisoryCashShortcuts = totalAmount => {
    const total = readWholeRupiah(totalAmount);
    if (total === null || total <= 0n) return [];

    const step = total <= 100000n
        ? 10000n
        : total <= 500000n
            ? 50000n
            : 100000n;
    const firstRoundedTender = ((total + step - 1n) / step) * step;
    const candidateValues = [
        String(total),
        String(firstRoundedTender),
        String(firstRoundedTender + step)
    ];

    return candidateValues.filter((value, index) =>
        candidateValues.indexOf(value) === index && !validatePaidAmount(value));
};

export const createSaleRequest = (
    items,
    paymentType,
    paidAmount,
    discountAmount = '0',
    description = ''
) => ({
    discountAmount: toRupiahRequestAmount(discountAmount.trim() || '0'),
    paidAmount: toRupiahRequestAmount(paidAmount),
    description: description.trim(),
    paymentType,
    saleItemList: items.map(item => ({
        itemSku: item.sku,
        quantity: item.quantity,
        stockLocation: saleLocation(item)
    }))
});

export const getSaleRequestSignature = request => JSON.stringify(request);

const hasValidCheckoutRequest = request => request
    && typeof request === 'object'
    && Object.values(PAYMENT_TYPES).includes(request.paymentType)
    && ['string', 'number'].includes(typeof request.paidAmount)
    && ['string', 'number'].includes(typeof request.discountAmount)
    && typeof request.description === 'string'
    && Array.isArray(request.saleItemList)
    && request.saleItemList.length > 0
    && request.saleItemList.every(line => line
        && typeof line.itemSku === 'string'
        && !!line.itemSku
        && typeof line.quantity === 'string'
        && ['STORE', 'WAREHOUSE'].includes(line.stockLocation));

const hasValidCheckoutAttempt = attempt => attempt
    && typeof attempt === 'object'
    && typeof attempt.ownerAccountId === 'string'
    && !!attempt.ownerAccountId
    && typeof attempt.key === 'string'
    && !!attempt.key
    && attempt.key.length <= 100
    && hasValidCheckoutRequest(attempt.request)
    && attempt.signature === getSaleRequestSignature(attempt.request)
    && Array.isArray(attempt.displayLines)
    && attempt.displayLines.every(line => line
        && typeof line.sku === 'string'
        && !!line.sku
        && typeof line.name === 'string'
        && typeof line.quantity === 'string'
        && typeof line.baseUnitOfMeasure === 'string');

export const readSaleCheckoutRecovery = ownerAccountId => {
    let rawState;

    try {
        rawState = sessionStorage.getItem(SALE_CHECKOUT_RECOVERY_STORAGE_KEY);
    } catch {
        return { status: 'unavailable' };
    }

    if (!rawState) return { status: 'empty' };

    try {
        const persistedState = JSON.parse(rawState);
        const attempt = persistedState?.attempt;
        const completed = persistedState?.completed;

        if (persistedState?.version === 1 && !attempt && typeof completed?.key === 'string'
            && completed.key && typeof completed.sale?.code === 'string' && completed.sale.code
            && typeof completed.ownerAccountId === 'string' && completed.ownerAccountId === persistedState.ownerAccountId
            && Object.values(PAYMENT_TYPES).includes(completed.sale.paymentType)) {
            return ownerAccountId && persistedState.ownerAccountId === ownerAccountId
                ? {
                    status: 'completed',
                    completed
                }
                : { status: 'empty' };
        }

        if (persistedState?.version !== 1 || !hasValidCheckoutAttempt(attempt)
            || persistedState.ownerAccountId !== attempt.ownerAccountId) {
            return { status: 'quarantined' };
        }

        if (!ownerAccountId || persistedState.ownerAccountId !== ownerAccountId) {
            return { status: 'foreign' };
        }

        return {
            status: 'available',
            attempt
        };
    } catch {
        return { status: 'quarantined' };
    }
};

const persistCheckoutState = (ownerAccountId, state) => {
    const serializedState = JSON.stringify({
        version: 1,
        ownerAccountId,
        ...state
    });

    sessionStorage.setItem(SALE_CHECKOUT_RECOVERY_STORAGE_KEY, serializedState);

    if (sessionStorage.getItem(SALE_CHECKOUT_RECOVERY_STORAGE_KEY) !== serializedState) {
        throw new Error('Checkout recovery state was not durably stored.');
    }
};

export const persistSaleCheckoutAttempt = (ownerAccountId, attempt) => {
    if (!ownerAccountId || attempt?.ownerAccountId !== ownerAccountId
        || !hasValidCheckoutAttempt(attempt)) {
        throw new Error('Checkout recovery identity or request is invalid.');
    }

    persistCheckoutState(ownerAccountId, { attempt });
};

export const persistSaleCheckoutResult = (ownerAccountId, completed) => {
    persistCheckoutState(ownerAccountId, { completed });
};

export const clearSaleCheckoutRecovery = (ownerAccountId, expectedKey) => {
    try {
        const rawState = sessionStorage.getItem(SALE_CHECKOUT_RECOVERY_STORAGE_KEY);
        if (!rawState) return;

        const persistedState = JSON.parse(rawState);
        if (persistedState?.version === 1
            && persistedState.ownerAccountId === ownerAccountId
            && (persistedState.attempt?.key === expectedKey || persistedState.completed?.key === expectedKey)) {
            sessionStorage.removeItem(SALE_CHECKOUT_RECOVERY_STORAGE_KEY);
        }
    } catch {
        // A retained exact attempt is safer than deleting unknown or differently owned state.
    }
};
