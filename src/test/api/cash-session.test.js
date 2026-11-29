import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiRequest = vi.hoisted(() => vi.fn());

vi.mock('@api/index.js', () => ({ default: apiRequest }));

import cashSessionApi from '@api/cash-session.js';

describe('cash session API', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiRequest.mockResolvedValue({});
    });

    it('gets paginated cash-session history with supported filters', async () => {
        const payload = {
            params: {
                page: 2,
                size: 20,
                status: 'CLOSED'
            },
            signal: new AbortController().signal
        };

        await cashSessionApi.getSessionHistory(payload);

        expect(apiRequest).toHaveBeenCalledWith({
            url: '/api/cash-sessions',
            method: 'GET',
            ...payload
        }, undefined);
    });

    it('gets the globally current cash session', async () => {
        const options = { signal: new AbortController().signal };

        await cashSessionApi.getCurrentSession(options);

        expect(apiRequest).toHaveBeenCalledWith({
            url: '/api/cash-sessions/current',
            method: 'GET'
        }, options);
    });

    it('posts only the verified opening-cash field', async () => {
        await cashSessionApi.openSession({ data: { openingCash: '500000.5000' } });

        expect(apiRequest).toHaveBeenCalledWith({
            url: '/api/cash-sessions/open',
            method: 'POST',
            data: { openingCash: '500000.5000' }
        }, undefined);
    });

    it('forwards the supplier-payment session verification deadline', async () => {
        await cashSessionApi.getCurrentSession({ timeout: 15000 });
        expect(apiRequest).toHaveBeenCalledWith({
            url: '/api/cash-sessions/current',
            method: 'GET',
            timeout: 15000
        }, { timeout: 15000 });
    });

    it('gets the server reconciliation preview for one session', async () => {
        const options = { signal: new AbortController().signal };

        await cashSessionApi.getExpectedCash(17, options);

        expect(apiRequest).toHaveBeenCalledWith({
            url: '/api/cash-sessions/17/expected-cash',
            method: 'GET',
            signal: options.signal,
            transformResponse: expect.any(Function)
        }, options);
    });

    it('preserves all four exact decimal totals from a numeric expected-cash response', async () => {
        await cashSessionApi.getExpectedCash(17);
        const [{ transformResponse }] = apiRequest.mock.calls[0];
        const response = transformResponse(`{
            "data": {
                "openingCash": 99999999999999.9999,
                "totalCashIn": 23456789012345.6790,
                "totalCashOut": 0.0000,
                "expectedClosingCash": 123456789012345.6789,
                "sessionId": 17
            }
        }`);

        expect(response.data).toEqual({
            openingCash: '99999999999999.9999',
            totalCashIn: '23456789012345.6790',
            totalCashOut: '0.0000',
            expectedClosingCash: '123456789012345.6789',
            sessionId: 17
        });
    });

    it('requests a one-based movement page and preserves numeric movement amounts', async () => {
        const signal = new AbortController().signal;
        const params = {
            page: 2,
            size: 10
        };
        await cashSessionApi.getSessionMovements(19, params, { signal });

        expect(apiRequest).toHaveBeenCalledWith({
            url: '/api/cash-sessions/19/movements',
            method: 'GET',
            params,
            signal,
            timeout: 15000,
            transformResponse: expect.any(Function)
        });

        const [{ transformResponse }] = apiRequest.mock.calls[0];
        const response = transformResponse(`{
            "data": {
                "content": [{ "id": 7, "amount": 999999999999999.9999, "referenceNo": "SALE-7" }],
                "totalElements": 21
            }
        }`);
        expect(response.data.content[0]).toEqual({
            id: 7,
            amount: '999999999999999.9999',
            referenceNo: 'SALE-7'
        });
        expect(response.data.totalElements).toBe(21);
    });

    it('posts only actual closing cash to the verified close endpoint', async () => {
        await cashSessionApi.closeSession(17, {
            data: { actualClosingCash: '495000.5000' }
        });

        expect(apiRequest).toHaveBeenCalledWith({
            url: '/api/cash-sessions/17/close',
            method: 'POST',
            data: { actualClosingCash: '495000.5000' }
        }, undefined);
    });

    it('gets one known session with cancellation support', async () => {
        const options = { signal: new AbortController().signal };
        await cashSessionApi.getSessionDetails(17, options);

        expect(apiRequest).toHaveBeenCalledWith({
            url: '/api/cash-sessions/17',
            method: 'GET',
            transformResponse: expect.any(Function),
            signal: options.signal
        }, undefined);
    });

    it('separates session-detail HTTP configuration from legacy and explicit loader options', async () => {
        const signal = new AbortController().signal;
        const config = {
            signal,
            timeout: 15000,
            useLoader: true
        };
        const request = {
            url: '/api/cash-sessions/15',
            method: 'GET',
            transformResponse: expect.any(Function),
            signal,
            timeout: 15000
        };

        await cashSessionApi.getSessionDetails(15, config);
        expect(apiRequest).toHaveBeenLastCalledWith(request, { useLoader: true });

        await cashSessionApi.getSessionDetails(15, config, { useLoader: false });
        expect(apiRequest).toHaveBeenLastCalledWith(request, { useLoader: false });
    });
});
