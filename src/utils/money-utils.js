const MAX_RUPIAH = 999999999999999n;
const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d+))?$/;
const rupiahDigits = new Intl.NumberFormat('id-ID');

const readDecimal = value => DECIMAL_PATTERN.exec(String(value ?? '').trim());

export const readWholeRupiah = value => {
    const match = readDecimal(value);
    if (!match || /[1-9]/.test(match[3] || '')) return null;

    return BigInt(match[1] + match[2]);
};

export const validateMoney = (value, label, { positive = false } = {}) => {
    const draft = String(value ?? '').trim();
    if (!draft) return `${ label } wajib diisi.`;
    if (draft.startsWith('-')) return `${ label } tidak boleh negatif.`;

    const amount = readWholeRupiah(draft);
    if (amount === null) return 'Masukkan nominal rupiah tanpa pecahan.';
    if (amount > MAX_RUPIAH) return 'Nominal maksimal Rp 999.999.999.999.999.';
    if (positive && amount === 0n) return `${ label } harus lebih dari nol.`;

    return '';
};

// A validated input has at most 15 digits, so its JSON number is exact.
export const toRupiahRequestAmount = value => {
    const amount = readWholeRupiah(value);
    return amount !== null && amount >= -MAX_RUPIAH && amount <= MAX_RUPIAH
        ? Number(amount)
        : null;
};

export const formatRupiah = value => {
    const match = readDecimal(value ?? '0');
    if (!match) return '-';

    const [, sign, integer, fraction = ''] = match;
    // Old responses can still contain decimals. Format to rupiah without changing the record.
    const rounded = BigInt(integer) + (fraction[0] >= '5' ? 1n : 0n);
    return `${ sign }Rp ${ rupiahDigits.format(rounded) }`;
};

// Quantity is scaled to four places and both factors are nonnegative.
export const roundRupiahLine = (scaledQuantity, unitPrice) =>
    (scaledQuantity * unitPrice + 5000n) / 10000n;
