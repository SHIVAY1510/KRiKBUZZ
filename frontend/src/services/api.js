import axios from 'axios';

// Production builds are served by the backend itself, so they default to the page's origin.
const DEFAULT_API_URL = import.meta.env.PROD ? window.location.origin : 'http://localhost:8000';

export const API_URL = import.meta.env.VITE_API_URL || DEFAULT_API_URL;
export const WS_URL = import.meta.env.VITE_WS_URL || API_URL.replace(/^http/, 'ws');

const api = axios.create({
  baseURL: API_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('krikbuzz_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// In-flight GET deduplication so concurrent mounts (including React StrictMode) share one request
const _inflightGets = new Map();
function dedupGet(url) {
  const existing = _inflightGets.get(url);
  if (existing) return existing;
  const req = api
    .get(url)
    .then((r) => r.data)
    .finally(() => {
      _inflightGets.delete(url);
    });
  _inflightGets.set(url, req);
  return req;
}

export const authApi = {
  signup: (data) => api.post('/api/auth/signup', data).then((r) => r.data),
  login: (data) => api.post('/api/auth/login', data).then((r) => r.data),
  me: () => dedupGet('/api/auth/me'),
};

export const matchApi = {
  list: () => dedupGet('/api/matches'),
  live: () => dedupGet('/api/matches/live'),
  upcoming: () => dedupGet('/api/matches/upcoming'),
  recent: () => dedupGet('/api/matches/recent'),
  refresh: () => dedupGet('/api/matches/refresh'),
  get: (id) => dedupGet(`/api/matches/${id}`),
  scorecard: (id) => dedupGet(`/api/matches/${id}/scorecard`),
  balls: (id, since = 0) => dedupGet(`/api/matches/${id}/balls?since=${since}`),
  simulate: (id) => api.post(`/api/matches/${id}/simulate`).then((r) => r.data),
  predict: (id, data) => api.post(`/api/matches/${id}/predictions`, data).then((r) => r.data),
  predictWinner: (id, predicted_winner) =>
    api.post(`/api/matches/${id}/predict-winner`, { predicted_winner }).then((r) => r.data),
  myPredictions: (id) => dedupGet(`/api/matches/${id}/predictions`),
  myAllPredictions: () => dedupGet('/api/predictions/me'),
  globalLeaderboard: () => dedupGet('/api/leaderboard'),
  leaderboard: (id) => dedupGet(`/api/matches/${id}/leaderboard`),
  getChat: (id) => dedupGet(`/api/matches/${id}/chat`),
  postChat: (id, text) => api.post(`/api/matches/${id}/chat`, { text }).then((r) => r.data),
  ask: (id, question) => api.post(`/api/matches/${id}/ask`, { question }).then((r) => r.data),
};

export default api;
