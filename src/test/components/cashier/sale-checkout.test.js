import { describe, expect, it } from 'vitest';

import {
    createSaleRequest,
    getAdvisoryCashChange,
    getAdvisoryCashShortcuts,
    getAdvisorySaleEstimate,
    getSaleRequestSignature,
    PAYMENT_TYPES,
    persistSaleCheckoutAttempt,
    readSaleCheckoutRecovery,
    SALE_CHECKOUT_RECOVERY_STORAGE_KEY,
    validateTender
} from '@components/cashier/sale-checkout.js';

describe('cashier sale preparation', () => {
    it('sums rounded lines after combining the same SKU and location', () => {
        expect(getAdvisorySaleEstimate([
            {
                sku: 'KAIN-1',
                price: '10005',
                quantity: '0.2500'
            },
            {
                sku: 'KAIN-1',
                stockLocation: 'STORE',
                price: '10005.00',
                quantity: '0.25'
            },
            {
                sku: 'KAIN-1',
                stockLocation: 'WAREHOUSE',
                price: '10005',
                quantity: '0.5'
            }
        ], '500.00')).toEqual({
            lineAmounts: {
                '["KAIN-1","STORE"]': '5003',
                '["KAIN-1","WAREHOUSE"]': '5003'
            },
            subtotalAmount: '10006',
            totalAmount: '9506',
            hasInvalidLine: false
        });
    });

    it('maps discount and its reason to existing backend fields without changing cart intent', () => {
        expect(createSaleRequest([
            {
                sku: 'KAIN-1',
                quantity: '0.125'
            }
        ], 'QRIS', '21043.00', '500', '  Harga langganan  ')).toEqual({
            discountAmount: 500,
            paidAmount: 21043,
            description: 'Harga langganan',
            paymentType: 'QRIS',
            saleItemList: [
                {
                    itemSku: 'KAIN-1',
                    quantity: '0.125',
                    stockLocation: 'STORE'
                }
            ]
        });
    });

    it('calculates exact whole-rupiah change and validates CASH and QRIS tender', () => {
        expect(getAdvisoryCashChange('20000', '18750')).toBe('1250');
        expect(getAdvisoryCashChange('18750.0000', '18750')).toBe('0');
        expect(getAdvisoryCashChange('18000', '18750')).toBeNull();
        expect(getAdvisoryCashChange('not-money', '18750')).toBeNull();
        expect(validateTender('18000', '18750', PAYMENT_TYPES.CASH)).toMatch(/kurang/);
        expect(validateTender('18751', '18750', PAYMENT_TYPES.QRIS)).toMatch(/harus sama/);
        expect(validateTender('18750.00', '18750', PAYMENT_TYPES.QRIS)).toBe('');
    });

    it('suggests exact and useful rounded CASH amounts without changing the official total', () => {
        expect(getAdvisoryCashShortcuts('18750')).toEqual([
            '18750',
            '20000',
            '30000'
        ]);
        expect(getAdvisoryCashShortcuts('3999996')).toEqual([
            '3999996',
            '4000000',
            '4100000'
        ]);
        expect(getAdvisoryCashShortcuts('not-money')).toEqual([]);
    });

    it('retains an ambiguous pre-V24 request with its original amount strings and key', () => {
        const request = {
            discountAmount: '0.0000',
            paidAmount: '12500.0000',
            description: '',
            paymentType: PAYMENT_TYPES.CASH,
            saleItemList: [
                {
                    itemSku: 'KAIN-1',
                    quantity: '0.5',
                    stockLocation: 'STORE'
                }
            ]
        };
        const attempt = {
            ownerAccountId: '101',
            key: 'sale-before-v24',
            request,
            signature: getSaleRequestSignature(request),
            displayLines: []
        };

        persistSaleCheckoutAttempt(attempt.ownerAccountId, attempt);
        expect(readSaleCheckoutRecovery(attempt.ownerAccountId)).toEqual({
            status: 'available',
            attempt
        });
        sessionStorage.removeItem(SALE_CHECKOUT_RECOVERY_STORAGE_KEY);
    });
});
