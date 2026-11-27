import axios from 'axios';

const apiClient = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically inject JWT token from localStorage into Authorization header
// and strip redundant leading '/api' if passed (since baseURL already includes '/api')
apiClient.interceptors.request.use(
  (config) => {
    if (config.url && config.url.startsWith('/api/')) {
      config.url = config.url.substring(4); // removes '/api' leaving '/...'
    }
    config.headers['Accept-Language'] = (() => { try { return localStorage.getItem('mediqueue_lang') || 'en'; } catch { return 'en'; } })();
    const token = localStorage.getItem('mediqueue_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export default apiClient;
