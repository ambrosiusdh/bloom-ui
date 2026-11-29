import { describe, expect, it } from 'vitest';

import {
    formatRupiah,
    readWholeRupiah,
    toRupiahRequestAmount,
    validateMoney
} from '@utils/money-utils.js';

describe('whole rupiah', () => {
    it.each([
        ['0', 0],
        ['12500', 12500],
        ['12500.00', 12500],
        ['999999999999999.00000', 999999999999999]
    ])('accepts %s and submits its exact number', (draft, amount) => {
        expect(validateMoney(draft, 'Nominal')).toBe('');
        expect(toRupiahRequestAmount(draft)).toBe(amount);
    });

    it.each(['-1', '12500.01', '1000000000000000', '1e2'])('rejects %s', draft => {
        expect(validateMoney(draft, 'Nominal')).toBeTruthy();
    });

    it('retains the sign and applies positive-only rules', () => {
        expect(readWholeRupiah('-1.00')).toBe(-1n);
        expect(validateMoney('-1', 'Nominal', { positive: true })).toMatch(/negatif/);
        expect(validateMoney('0.00', 'Nominal', { positive: true })).toMatch(/lebih dari nol/);
    });

    it.each([
        ['125000.00', 'Rp 125.000'],
        ['-125000', '-Rp 125.000'],
        ['9007199254740993', 'Rp 9.007.199.254.740.993']
    ])('formats %s exactly as %s', (amount, label) => {
        expect(formatRupiah(amount)).toBe(label);
    });
});
