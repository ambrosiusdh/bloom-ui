import { create } from 'zustand'

import api from '@api/auth.js'

export const LOGOUT_SIGNAL_KEY = 'bloom.auth.logout';

const LOGOUT_SIGNAL = 'logout';

const openLogoutChannel = () => {
    try {
        return typeof BroadcastChannel === 'function' ? new BroadcastChannel(LOGOUT_SIGNAL_KEY) : null;
    } catch {
        return null;
    }
};

const broadcastLogout = () => {
    const channel = openLogoutChannel();

    if (channel) {
        channel.postMessage(LOGOUT_SIGNAL);
        channel.close();
        return;
    }

    try {
        window.localStorage.setItem(LOGOUT_SIGNAL_KEY, LOGOUT_SIGNAL);
        window.localStorage.removeItem(LOGOUT_SIGNAL_KEY);
    } catch {
        // Server logout still applies if the browser blocks cross-tab messaging.
    }
};

let currentUserRequestId = 0;

const useAuthStore = create((set, get) => ({
    currentUser: null,
    authStatus: 'checking',

    clearSession: (authStatus = 'unauthenticated') => {
        currentUserRequestId += 1;
        set({
            currentUser: null,
            authStatus
        });
    },

    listenForLogout: () => {
        const channel = openLogoutChannel();
        const onMessage = event => {
            if (event.data === LOGOUT_SIGNAL) {
                get().clearSession();
            }
        };
        const onStorage = event => {
            if (event.key === LOGOUT_SIGNAL_KEY && event.newValue === LOGOUT_SIGNAL) {
                get().clearSession();
            }
        };

        channel?.addEventListener('message', onMessage);
        window.addEventListener('storage', onStorage);

        return () => {
            channel?.close();
            window.removeEventListener('storage', onStorage);
        };
    },

    getCurrentUser: async () => {
        const requestId = ++currentUserRequestId;
        set({ authStatus: 'checking' });

        try {
            const response = await api.getCurrentUser()
            const currentUser = response.data?.data;

            if (requestId !== currentUserRequestId) {
                return null;
            }

            if (response.status !== 200 || !currentUser?.username
                || typeof currentUser.accountId !== 'string' || !currentUser.accountId) {
                set({
                    currentUser: null,
                    authStatus: 'unauthenticated'
                });
                return null;
            }

            set({
                currentUser,
                authStatus: 'authenticated'
            });
            return response
        } catch {
            if (requestId === currentUserRequestId) {
                set({
                    currentUser: null,
                    authStatus: 'unauthenticated'
                });
            }

            return null;
        }
    },

    doLogin: async (payload, options) => {
        const requestId = currentUserRequestId;
        const { data: response } = await api.doLogin(payload, options);

        return requestId === currentUserRequestId ? response : null;
    },

    doLogout: async () => {
        const { data: response } = await api.doLogout();

        get().clearSession();
        broadcastLogout();
        return response;
    }
}));

export default useAuthStore;
