/**
 * API client for the patient mobile app.
 * Separate from apiClient on purpose: it only ever sends the mobile (single-booking) token,
 * never the website/staff login token.
 *
 * Native builds have no Vite proxy → set VITE_API_URL (e.g. https://api.yourclinic.com) in .env.mobile.
 * On the web (/m preview) it falls back to the relative /api proxy.
 */
import axios from 'axios';

export const MOBILE_TOKEN_KEY = 'mediqueue_mobile_token';

const base = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api`
  : '/api';

const mobileApi = axios.create({ baseURL: base, timeout: 15000 });

mobileApi.interceptors.request.use((config) => {
  config.headers['Accept-Language'] = (() => { try { return localStorage.getItem('mediqueue_lang') || 'en'; } catch { return 'en'; } })();
  const token = localStorage.getItem(MOBILE_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default mobileApi;
