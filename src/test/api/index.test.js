import { describe, expect, it, vi } from 'vitest';

const axiosMocks = vi.hoisted(() => {
    const request = vi.fn();
    const useResponseInterceptor = vi.fn();

    request.interceptors = {
        response: {
            use: useResponseInterceptor
        }
    };

    return {
        create: vi.fn(() => request),
        request,
        useResponseInterceptor
    };
});

vi.mock('axios', () => ({
    default: {
        create: axiosMocks.create
    }
}));

import { API_DOMAIN_ERROR_CODE } from '@api/error-contract.js';
import api, { API_ERROR_CATEGORY, normalizeApiError } from '@api/index.js';

const createHttpError = (status, data = {}) => ({
    response: { status, data }
});

describe('normalizeApiError', () => {
    it.each([
        [400, 'supplier_payment_amount_invalid', 'initialPayment.amount', undefined],
        [409, 'supplier_payment_amount_exceeds_outstanding', 'amount', 12500]
    ])('uses supplier payment validation metadata on HTTP %s', (status, validationCode, field, maximumAmount) => {
        const error = normalizeApiError(createHttpError(status, {
            code: status,
            validationCode,
            field,
            maximumAmount,
            message: 'Server detail'
        }));

        expect(error).toMatchObject({
            status,
            domainCode: validationCode,
            field,
            maximumAmount
        });
        expect(error.category).toBe(status === 400 ? 'validation' : 'conflict');
    });

    it.each([
        [409, 'goods_receipt_has_payments'],
        [409, 'goods_receipt_insufficient_stock'],
        [404, 'goods_receipt_not_found'],
        [404, 'supplier_not_found'],
        [400, 'goods_receipt_code_invalid'],
        [409, 'goods_receipt_code_already_exists'],
        [404, 'goods_receipt_submission_not_found']
    ])('preserves the lifecycle rejection code %s %s', (status, code) => {
        expect(normalizeApiError(createHttpError(status, {
            code,
            message: 'internal detail'
        }))).toMatchObject({
            status,
            domainCode: code
        });
    });

    it.each([
        [
            'authentication failures',
            createHttpError(401, { error: 'Unauthorized' }),
            API_ERROR_CATEGORY.AUTHENTICATION,
            401
        ],
        [
            'authorization failures',
            createHttpError(403),
            API_ERROR_CATEGORY.AUTHORIZATION,
            403
        ],
        [
            'not-found failures',
            createHttpError(404),
            API_ERROR_CATEGORY.NOT_FOUND,
            404
        ],
        [
            'conflicts',
            createHttpError(409),
            API_ERROR_CATEGORY.CONFLICT,
            409
        ]
    ])('normalizes %s', (_description, error, category, status) => {
        expect(normalizeApiError(error)).toMatchObject({
            name: 'ApiError',
            category,
            status,
            validationErrors: []
        });
    });

    it('preserves safe validation details without retaining the backend payload', () => {
        const normalizedError = normalizeApiError(createHttpError(400, {
            errorType: 'ValidationFailed',
            message: [
                { field: 'name', message: 'must not be blank' },
                { field: 'quantity', message: 'must be positive' },
                { field: 42, message: 'ignored' }
            ]
        }));

        expect(normalizedError).toMatchObject({
            category: API_ERROR_CATEGORY.VALIDATION,
            status: 400,
            validationErrors: [
                { field: 'name', message: 'must not be blank' },
                { field: 'quantity', message: 'must be positive' }
            ]
        });
        expect(normalizedError.response).toBeUndefined();
    });

    it('distinguishes network and unexpected failures', () => {
        expect(normalizeApiError({ request: {} })).toMatchObject({
            category: API_ERROR_CATEGORY.NETWORK,
            status: null
        });
        expect(normalizeApiError(new Error('unexpected'))).toMatchObject({
            category: API_ERROR_CATEGORY.UNEXPECTED,
            status: null
        });
    });

    it('maps the backend legacy duplicate-category response to a domain conflict', () => {
        expect(normalizeApiError(createHttpError(400, {
            errorType: 'ResponseStatusException',
            message: 'Item Category already exists',
            code: 400
        }))).toMatchObject({
            category: API_ERROR_CATEGORY.CONFLICT,
            domainCode: API_DOMAIN_ERROR_CODE.ITEM_CATEGORY_ALREADY_EXISTS,
            status: 400
        });
    });

    it('maps the agreed duplicate-SKU response without exposing backend details', () => {
        const normalized = normalizeApiError(createHttpError(409, {
            success: false,
            code: 'item_sku_already_exists',
            errorType: 'ItemSkuAlreadyExistsException',
            message: 'Item SKU already exists: QA1106-K7-A',
            field: 'sku',
            rejectedValue: 'QA1106-K7-A'
        }));

        expect(normalized).toMatchObject({
            category: API_ERROR_CATEGORY.CONFLICT,
            domainCode: API_DOMAIN_ERROR_CODE.ITEM_SKU_ALREADY_EXISTS,
            status: 409,
            validationErrors: []
        });
        expect(normalized.message).not.toContain('QA1106-K7-A');
        expect(normalized.response).toBeUndefined();
    });

    it.each([
        [409, { code: 'unknown_conflict' }],
        [409, {
            errorType: 'ItemSkuAlreadyExistsException',
            message: 'Item SKU already exists: QA1106-K7-A'
        }],
        [500, { code: 'item_sku_already_exists' }],
        [500, {
            code: 500,
            success: false,
            errorType: 'InternalServerError',
            message: 'An unexpected error occurred'
        }]
    ])('does not infer duplicate SKU from unrelated or malformed errors (%s)', (status, data) => {
        expect(normalizeApiError(createHttpError(status, data)).domainCode).toBeNull();
    });

    it.each([
        ['sale_insufficient_stock', API_DOMAIN_ERROR_CODE.SALE_INSUFFICIENT_STOCK],
        ['sale_paid_less_than_total', API_DOMAIN_ERROR_CODE.SALE_PAID_LESS_THAN_TOTAL],
        ['sale_qris_payment_mismatch', API_DOMAIN_ERROR_CODE.SALE_QRIS_PAYMENT_MISMATCH]
    ])('preserves structured sale domain code %s', (code, domainCode) => {
        expect(normalizeApiError(createHttpError(400, {
            errorType: 'BusinessException',
            message: 'safe normalized message',
            code
        }))).toMatchObject({ domainCode });
    });

    it.each([
        ['CashSessionConflictException', API_DOMAIN_ERROR_CODE.CASH_SESSION_CONFLICT],
        ['CheckoutIdempotencyConflictException', API_DOMAIN_ERROR_CODE.CHECKOUT_IDEMPOTENCY_CONFLICT],
        ['IdempotencyConflictException', API_DOMAIN_ERROR_CODE.STOCK_TRANSFER_IDEMPOTENCY_CONFLICT]
    ])('maps checkout conflict type %s without exposing its raw payload', (errorType, domainCode) => {
        const normalized = normalizeApiError(createHttpError(409, {
            errorType,
            message: 'backend detail',
            code: 409
        }));

        expect(normalized).toMatchObject({
            category: API_ERROR_CATEGORY.CONFLICT,
            domainCode,
            status: 409
        });
        expect(normalized.response).toBeUndefined();
    });

    it.each([
        [
            500,
            'Printer tidak ditemukan',
            API_DOMAIN_ERROR_CODE.PRINTER_NOT_FOUND
        ],
        [
            404,
            'Transaksi tidak ditemukan',
            API_DOMAIN_ERROR_CODE.SALE_NOT_FOUND
        ]
    ])('preserves the backend print domain error for status %s', (status, message, domainCode) => {
        expect(normalizeApiError(createHttpError(status, {
            errorType: 'ResponseStatusException',
            message,
            code: status
        }))).toMatchObject({
            domainCode,
            status
        });
    });

    it('does not classify a printer message returned with the wrong status', () => {
        expect(normalizeApiError(createHttpError(400, {
            errorType: 'ResponseStatusException',
            message: 'Printer tidak ditemukan'
        }))).toMatchObject({
            domainCode: null,
            status: 400
        });
    });

    it('does not classify an unexpected status from the legacy message alone', () => {
        expect(normalizeApiError(createHttpError(500, {
            errorType: 'ResponseStatusException',
            message: 'Item Category already exists'
        }))).toMatchObject({
            category: API_ERROR_CATEGORY.UNEXPECTED,
            domainCode: null,
            status: 500
        });
    });
});

it('preserves large monetary JSON tokens before Axios parses the response', () => {
    const [preserveMoney] = axiosMocks.create.mock.calls[0][0].transformResponse;
    const body = JSON.stringify({
        data: {
            totalSalesAmount: 'large',
            outstandingAmount: 'negative',
            paidAmount: 12500,
            stockStore: 0.1234,
            message: 'Embedded "amount": 9007199254740993'
        }
    }).replace('"large"', '9007199254740993').replace('"negative"', '-9007199254740995');

    expect(JSON.parse(preserveMoney.call({}, body)).data).toEqual({
        totalSalesAmount: '9007199254740993',
        outstandingAmount: '-9007199254740995',
        paidAmount: 12500,
        stockStore: 0.1234,
        message: 'Embedded "amount": 9007199254740993'
    });
});

describe('api', () => {
    it('rejects the normalized error from the existing Axios interceptor', async () => {
        const [, rejectResponse] = axiosMocks.useResponseInterceptor.mock.calls[0];
        const axiosError = createHttpError(409, { message: 'stale record' });

        axiosMocks.request.mockImplementation(() => Promise.reject(axiosError).catch(rejectResponse));

        await expect(api({ url: '/example' })).rejects.toMatchObject({
            name: 'ApiError',
            category: API_ERROR_CATEGORY.CONFLICT,
            status: 409,
            validationErrors: []
        });
    });

    it('redirects an expired session to login while preserving the internal destination', async () => {
        const [, rejectResponse] = axiosMocks.useResponseInterceptor.mock.calls[0];
        const assign = vi.fn();
        vi.stubGlobal('window', {
            location: {
                pathname: '/items',
                search: '?page=2',
                hash: '#stock',
                assign
            }
        });

        await expect(rejectResponse(createHttpError(401))).rejects.toMatchObject({
            category: API_ERROR_CATEGORY.AUTHENTICATION
        });
        expect(assign).toHaveBeenCalledWith(
            '/login?redirect=%2Fitems%3Fpage%3D2%23stock&reason=session-expired'
        );

        vi.unstubAllGlobals();
    });

    it('lets the protected-entry gate handle an initial unauthenticated session check', async () => {
        const [, rejectResponse] = axiosMocks.useResponseInterceptor.mock.calls[0];
        const assign = vi.fn();
        vi.stubGlobal('window', {
            location: {
                pathname: '/items',
                search: '',
                hash: '',
                assign
            }
        });
        const error = {
            ...createHttpError(401),
            config: { skipAuthRedirect: true }
        };

        await expect(rejectResponse(error)).rejects.toMatchObject({
            category: API_ERROR_CATEGORY.AUTHENTICATION
        });
        expect(assign).not.toHaveBeenCalled();

        vi.unstubAllGlobals();
    });
});
