import api from '@api/index.js';
import { preserveMoneyTokens } from '@api/money-response.js';
import { CASH_SESSION } from '@api/path/index.js';

export const parseCashResponse = body => {
    if (typeof body !== 'string') return body;

    try {
        return JSON.parse(preserveMoneyTokens(body, true));
    } catch {
        return body;
    }
};

const getSessionHistory = (payload, options) => api({
    url: CASH_SESSION.list,
    method: 'GET',
    ...payload
}, options);

const getCurrentSession = options => api({
    url: CASH_SESSION.current,
    method: 'GET',
    ...(options?.timeout ? { timeout: options.timeout } : {})
}, options);

const openSession = (payload, options) => api({
    url: CASH_SESSION.open,
    method: 'POST',
    data: payload?.data
}, options);

const getSessionDetails = (sessionId, configOrOptions, options) => {
    const { useLoader, timeout, signal } = configOrOptions || {};

    return api({
        url: CASH_SESSION.detail(sessionId),
        method: 'GET',
        transformResponse: parseCashResponse,
        ...(timeout ? { timeout } : {}),
        ...(signal ? { signal } : {})
    }, options ?? (useLoader === undefined ? undefined : { useLoader }));
};

const getExpectedCash = (sessionId, options) => api({
    url: CASH_SESSION.expectedCash(sessionId),
    method: 'GET',
    signal: options?.signal,
    ...(options?.timeout ? { timeout: options.timeout } : {}),
    transformResponse: parseCashResponse
}, options);

const getSessionMovements = (sessionId, params, { signal } = {}) => api({
    url: CASH_SESSION.movements(sessionId),
    method: 'GET',
    params,
    signal,
    timeout: 15000,
    transformResponse: parseCashResponse
});

const closeSession = (sessionId, payload, options) => api({
    url: CASH_SESSION.close(sessionId),
    method: 'POST',
    data: payload?.data
}, options);

export default {
    getSessionHistory,
    getCurrentSession,
    openSession,
    getSessionDetails,
    getSessionMovements,
    getExpectedCash,
    closeSession
};
