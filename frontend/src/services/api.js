import axios from 'axios';

export const TOKEN_KEY = 'pfd_token';

const api = axios.create({ baseURL: `${import.meta.env.VITE_API_URL || ''}/api` });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const isAuthCall = err.config?.url?.startsWith('/auth/login') || err.config?.url?.startsWith('/auth/register');
    if (err.response?.status === 401 && !isAuthCall) {
      localStorage.removeItem(TOKEN_KEY);
      if (!['/login', '/register'].includes(window.location.pathname)) window.location.assign('/login');
    }
    return Promise.reject(err);
  }
);

// Normalises server/network errors into { message, fieldErrors }
export function parseError(err) {
  const data = err.response?.data;
  if (!err.response) return { message: 'Cannot reach the server. Check that the API is running.', fieldErrors: {} };
  const fieldErrors = {};
  (data?.errors || []).forEach((e) => { if (e.field && !fieldErrors[e.field]) fieldErrors[e.field] = e.message; });
  return { message: data?.message || 'Something went wrong. Try again.', fieldErrors };
}

export default api;
