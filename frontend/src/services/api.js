import axios from 'axios';

const TOKEN_KEY = 'shp_token';
const USER_KEY = 'shp_user';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setSession = (token, user) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};
export const clearSession = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};
export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
};

const api = axios.create({ baseURL: '/api', timeout: 30000 });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && !error.config?.url?.includes('/auth/login')) {
      clearSession();
      if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
    }
    const message =
      error.response?.data?.message ||
      (error.code === 'ECONNABORTED' ? 'The request timed out, please try again' : 'Something went wrong');
    return Promise.reject(Object.assign(new Error(message), { status, details: error.response?.data?.errors }));
  }
);

export const apiGet = (url, config) => api.get(url, config).then((r) => r.data.data);
export const apiPost = (url, body, config) => api.post(url, body, config).then((r) => r.data);
export const apiPut = (url, body) => api.put(url, body).then((r) => r.data);
export const apiPatch = (url, body) => api.patch(url, body).then((r) => r.data);
export const apiDelete = (url) => api.delete(url).then((r) => r.data);

export const uploadUrl = (path) => path;

/**
 * Authenticated file download. Protected uploads live behind /api/files/*, so a
 * plain anchor would be rejected without the bearer token.
 */
export const downloadFile = async (url, fallbackName = 'download') => {
  const response = await api.get(url, { responseType: 'blob' });
  const disposition = response.headers?.['content-disposition'] || '';
  const match = /filename\*?="?([^";]+)"?/.exec(disposition);
  const name = match ? decodeURIComponent(match[1]) : fallbackName;
  const href = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
};

export default api;
