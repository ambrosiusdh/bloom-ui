import {
    toRupiahRequestAmount,
    validateMoney
} from '@utils/money-utils.js';

export const EXPENSE_CATEGORIES = {
    STORE_OPERATIONAL: 'Operasional toko',
    FOOD_AND_DRINK: 'Makanan dan minuman',
    CHARITY: 'Amal',
    EMERGENCY_PURCHASE: 'Pembelian mendesak',
    OWNER_WITHDRAWAL: 'Penarikan pemilik',
    OTHER: 'Lainnya'
};

export const canVoidExpense = record => record?.canVoid === true && record.voidBlockReason === null && record.voided === false;
export const expenseStatusLabel = record => record?.voided ? 'Dibatalkan' : 'Aktif';
export const expenseClassificationLabel = record => record?.operationalExpense
    ? 'Operasional'
    : 'Nonoperasional';
export const expenseVoidEligibility = record => {
    if (canVoidExpense(record)) {
        return 'Dapat dibatalkan menurut server.';
    }

    if (record?.voidBlockReason === 'ALREADY_VOIDED') {
        return 'Sudah dibatalkan. Catatan audit tetap tersimpan.';
    }

    if (record?.voidBlockReason === 'CASH_SESSION_CLOSED') {
        return 'Sesi kas sudah ditutup. Pembatalan setelah tutup kas tidak tersedia.';
    }

    return 'Kelayakan pembatalan belum dapat dipastikan. Muat ulang data.';
};

// Compare decimal representations without floating-point arithmetic or rounding.
const canonicalExpenseAmount = value => {
    const text = String(value ?? '').trim();
    if (!/^\d+(?:\.\d+)?$/.test(text)) {
        return null;
    }

    const [whole, fraction = ''] = text.split('.');
    return `${ whole.replace(/^0+(?=\d)/, '') }.${ fraction.replace(/0+$/, '') }`;
};

const hasKnownExpenseEligibility = record => {
    if (record?.voided) {
        return record.canVoid === false && record.voidBlockReason === 'ALREADY_VOIDED';
    }

    return record?.canVoid === true && record.voidBlockReason === null
        || record?.canVoid === false && record.voidBlockReason === 'CASH_SESSION_CLOSED';
};

const instantParts = value => {
    const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(value);
    if (!match) return null;

    return {
        seconds: Date.parse(`${ match[1] }Z`) / 1000,
        nanos: Number((match[2] || '').padEnd(9, '0'))
    };
};

const matchesPersistedVoidTime = (stored, confirmed) => {
    if (stored === confirmed) return true;

    const actual = instantParts(stored);
    const prior = instantParts(confirmed);
    if (!actual || !prior) return false;

    // Older POST responses could contain nanoseconds before PostgreSQL stored the audit to microsecond precision.
    const difference = (actual.seconds - prior.seconds) * 1_000_000_000 + actual.nanos - prior.nanos;
    return actual.nanos % 1000 === 0 && Math.abs(difference) < 1000;
};

export const validCreatedExpenseRecord = (record, request) => {
    const amount = canonicalExpenseAmount(record?.amount);

    return !!record?.id
        && record.cashSessionId === request.expectedCashSessionId
        && amount !== null
        && amount === canonicalExpenseAmount(request.amount)
        && record.category === request.category
        && (record.description ?? null) === (request.description ?? null)
        && record.operationalExpense === (request.category !== 'OWNER_WITHDRAWAL')
        && typeof record.voided === 'boolean'
        && hasKnownExpenseEligibility(record)
        && !!record.createdAt
        && !!record.createdBy
        && (!record.voided || (!!record.voidedReason && !!record.voidedAt && !!record.voidedBy));
};

export const validExpenseVoidRecord = (record, original) => {
    const amount = canonicalExpenseAmount(record?.amount);

    return record?.id === original.id
        && record.cashSessionId === original.cashSessionId
        && amount !== null
        && amount === canonicalExpenseAmount(original.amount)
        && !!record.category
        && record.category === original.category
        && (record.description ?? null) === (original.description ?? null)
        && record.operationalExpense === original.operationalExpense
        && !!record.createdAt
        && record.createdAt === original.createdAt
        && !!record.createdBy
        && record.createdBy === original.createdBy
        && typeof record.voided === 'boolean'
        && hasKnownExpenseEligibility(record)
        && (!record.voided || (!!record.voidedReason && !!record.voidedAt && !!record.voidedBy))
        && (!original.voided || (record.voided
            && record.voidedReason === original.voidedReason
            && matchesPersistedVoidTime(record.voidedAt, original.voidedAt)
            && record.voidedBy === original.voidedBy));
};

export const validateExpenseVoidReason = reason => !reason.trim() ? 'Alasan pembatalan wajib diisi.'
    : reason.length > 255 ? 'Alasan pembatalan maksimal 255 karakter.' : '';

export const hasExpectedExpenseSession = request => Number.isSafeInteger(request?.expectedCashSessionId)
    && request.expectedCashSessionId > 0;

export const expenseRequest = (draft, expectedCashSessionId) => ({
    expectedCashSessionId,
    amount: toRupiahRequestAmount(draft.amount),
    category: draft.category,
    description: draft.description.trim() || null
});

export const validateExpense = draft => ({
    amount: validateMoney(draft.amount, 'Nominal pengeluaran', { positive: true }),
    category: Object.hasOwn(EXPENSE_CATEGORIES, draft.category) ? '' : 'Pilih kategori pengeluaran.',
    description: (draft.description || '').trim().length > 255 ? 'Alasan / catatan maksimal 255 karakter.'
        : draft.category === 'OTHER' && !draft.description?.trim() ? 'Alasan / catatan wajib untuk kategori Lainnya.' : ''
});
