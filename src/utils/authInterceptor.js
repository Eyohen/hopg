import { URL as API_URL } from '../url';

// Routes that handle an expired token themselves (CartContext falls back to the
// guest cart) and auth endpoints, where a 401 means bad credentials, not expiry.
const SKIP_PATHS = ['/api/cart', '/api/auth/'];

// Pages that require a logged-in user -> where to send them when the token dies.
const LOGIN_REDIRECTS = [
  { prefix: '/dashboard', to: '/admin-login' },
  { prefix: '/profile', to: '/login' },
];

const hasAuthHeader = (input, init) => {
  const headers = init?.headers || (typeof input !== 'string' && input?.headers);
  if (!headers) return false;
  if (typeof headers.get === 'function') return !!headers.get('Authorization');
  return Object.keys(headers).some((k) => k.toLowerCase() === 'authorization');
};

const requestUrl = (input) =>
  typeof input === 'string' ? input : input?.url || String(input);

let handling = false;

/**
 * Wraps window.fetch so that any 401 on an authenticated API call clears the
 * stale token and, on login-only pages, sends the user to the right login page
 * instead of leaving them with raw "Access token expired" errors.
 */
export const installAuthInterceptor = () => {
  if (typeof window === 'undefined' || window.__authInterceptorInstalled) return;
  window.__authInterceptorInstalled = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init);

    if (response.status !== 401 || !hasAuthHeader(input, init)) return response;

    const url = requestUrl(input);
    if (API_URL && !url.startsWith(API_URL)) return response;
    if (SKIP_PATHS.some((p) => url.includes(p))) return response;

    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch (e) {
      // storage unavailable - nothing to clear
    }

    const path = window.location.pathname;
    const target = LOGIN_REDIRECTS.find((r) => path.startsWith(r.prefix));
    if (!target) return response;

    if (!handling) {
      handling = true;
      window.location.assign(target.to);
    }
    // We're navigating away: keep callers from flashing error alerts meanwhile.
    return new Promise(() => {});
  };
};
