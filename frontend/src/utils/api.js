import axios from 'axios';
import { forgetUser } from './look';

const api = axios.create({
  baseURL: 'http://localhost:8081/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const NO_PERMISSION = 'Your account does not have permission for this.';

let loggingOut = false;

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // 401 = unauthenticated (expired/missing token) → logout
    // 403 = authenticated but no permission → do NOT logout, let the page handle it
    // A wrong password is also a 401: the login page shows that itself
    if (err.response?.status === 401 && !loggingOut && !err.config?.url?.startsWith('/auth/login')) {
      loggingOut = true;
      forgetUser();
      window.location.href = '/login?ended=1';
    }
    // The server refuses with an error object. The pages show err.response.data, which has to be a text:
    // give them one that says what is wrong. The login page gets its own text from the server and keeps it.
    if (err.response?.status === 403 && (typeof err.response.data !== 'string' || !err.response.data)) {
      err.response.data = NO_PERMISSION;
      err.message = NO_PERMISSION;
    }
    return Promise.reject(err);
  }
);

/** Opens the images of a study in the viewer (public/viewer.html), in a tab of its own. It uses the login of this app. */
export const openDicomViewer = (studyInstanceUid) => {
  window.open(`/viewer.html?StudyInstanceUIDs=${encodeURIComponent(studyInstanceUid)}`, '_blank', 'noopener');
};

export default api;
