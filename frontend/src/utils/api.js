import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:8081/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let loggingOut = false;

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // 401 = unauthenticated (expired/missing token) → logout
    // 403 = authenticated but no permission → do NOT logout, let the page handle it
    if (err.response?.status === 401 && !loggingOut) {
      loggingOut = true;
      localStorage.clear();
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
