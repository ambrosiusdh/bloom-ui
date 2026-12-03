import { beforeEach, describe, expect, it, vi } from 'vitest';

const authApi = vi.hoisted(() => ({
    doLogin: vi.fn(),
    doLogout: vi.fn(),
    getCurrentUser: vi.fn()
}));

vi.mock('@api/auth.js', () => ({ default: authApi }));

import useAuthStore, { LOGOUT_SIGNAL_KEY } from '@stores/modules/auth.js';

describe('auth store', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useAuthStore.setState({ currentUser: null, authStatus: 'checking' });
    });

    it('uses the current-session response as the authenticated state', async () => {
        authApi.getCurrentUser.mockResolvedValue({
            status: 200,
            data: {
                data: {
                    accountId: '41',
                    username: 'kasir',
                    name: 'Kasir'
                }
            }
        });

        await useAuthStore.getState().getCurrentUser();

        expect(useAuthStore.getState()).toMatchObject({
            authStatus: 'authenticated',
            currentUser: {
                accountId: '41',
                username: 'kasir',
                name: 'Kasir'
            }
        });
    });

    it('requires immutable identity even when a legacy response has a username', async () => {
        authApi.getCurrentUser.mockResolvedValue({
            status: 200,
            data: {
                data: {
                    username: 'kasir',
                    name: 'Kasir'
                }
            }
        });

        await useAuthStore.getState().getCurrentUser();

        expect(useAuthStore.getState()).toMatchObject({
            authStatus: 'unauthenticated',
            currentUser: null
        });
    });

    it('clears the session when the current-session check expires', async () => {
        authApi.getCurrentUser.mockRejectedValue(new Error('expired'));

        await useAuthStore.getState().getCurrentUser();

        expect(useAuthStore.getState()).toMatchObject({
            authStatus: 'unauthenticated',
            currentUser: null
        });
    });

    it('preserves normalized login failures for the form to render safely', async () => {
        const failure = Object.assign(new Error('Sesi Anda telah berakhir.'), {
            name: 'ApiError',
            category: 'authentication'
        });
        authApi.doLogin.mockRejectedValue(failure);

        await expect(useAuthStore.getState().doLogin({ data: {} })).rejects.toBe(failure);
    });

    it('clears the local session and broadcasts a credential-free signal after successful logout', async () => {
        const channel = new BroadcastChannel(LOGOUT_SIGNAL_KEY);
        const message = new Promise(resolve => {
            channel.addEventListener('message', event => resolve(event.data), { once: true });
        });
        useAuthStore.setState({
            currentUser: {
                accountId: '41',
                username: 'kasir'
            },
            authStatus: 'authenticated'
        });
        authApi.doLogout.mockResolvedValue({ data: { code: 200 } });

        try {
            await useAuthStore.getState().doLogout();

            expect(useAuthStore.getState()).toMatchObject({
                currentUser: null,
                authStatus: 'unauthenticated'
            });
            await expect(message).resolves.toBe('logout');
        } finally {
            channel.close();
        }
    });

    it('discards a pending login response superseded by session invalidation', async () => {
        let resolveLogin;
        authApi.doLogin.mockReturnValue(new Promise(resolve => {
            resolveLogin = resolve;
        }));

        const store = useAuthStore.getState();
        const login = store.doLogin({ data: {} });

        store.clearSession();
        resolveLogin({ data: { code: 200 } });

        await expect(login).resolves.toBeNull();
        expect(useAuthStore.getState().authStatus).toBe('unauthenticated');
    });
});
