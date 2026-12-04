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
 * File URLs arrive from the API as '/api/files/...', while this client is
 * already rooted at '/api'. Sending the raw URL would request
 * '/api/api/files/...' and fail with 404, so the duplicated prefix is removed.
 */
const apiPath = (url) => String(url || '').replace(/^\/api(?=\/)/, '');

const fileNameFrom = (disposition, fallback) => {
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition || '');
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1].trim());
    } catch {
      /* fall through to the plain parameter */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition || '');
  if (plain) {
    try {
      return decodeURIComponent(plain[1].trim());
    } catch {
      return plain[1].trim();
    }
  }
  return fallback;
};

/**
 * Authenticated file fetch. Protected uploads live behind /api/files/*, so a
 * plain anchor or <img src> would be rejected without the bearer token.
 */
export const fetchFileBlob = async (url, fallbackName = 'file') => {
  try {
    const response = await api.get(apiPath(url), { responseType: 'blob', timeout: 60000 });
    return {
      blob: response.data,
      name: fileNameFrom(response.headers?.['content-disposition'], fallbackName),
      mimeType: response.headers?.['content-type'] || response.data?.type || '',
    };
  } catch (error) {
    // Error bodies are blobs on a blob request; read the JSON message inside.
    let message = error.message;
    const data = error.response?.data;
    if (data && typeof data.text === 'function') {
      try {
        const parsed = JSON.parse(await data.text());
        if (parsed?.message) message = parsed.message;
      } catch {
        /* keep the interceptor message */
      }
    }
    throw Object.assign(new Error(message || 'Could not open this file'), { status: error.status });
  }
};

/** Download a protected upload with its real file name. */
export const downloadFile = async (url, fallbackName = 'download') => {
  const { blob, name } = await fetchFileBlob(url, fallbackName);
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name || fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke later so the browser has time to start the download.
  setTimeout(() => URL.revokeObjectURL(href), 20000);
};

/** Blob URL for in-app viewing (PDF, image or text). The caller revokes it. */
export const openFilePreview = async (url, fallbackName = 'file') => {
  const { blob, name, mimeType } = await fetchFileBlob(url, fallbackName);
  return { objectUrl: URL.createObjectURL(blob), name, mimeType: mimeType || blob.type };
};

export default api;
