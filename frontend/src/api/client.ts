import axios from 'axios';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
});

// Security trade-off (workspace _discovery/FINDINGS.md L7, accepted): the JWT
// lives in localStorage, so any XSS on this origin could exfiltrate the bearer
// token. Hardening would mean an HttpOnly cookie + CSRF protection; the app
// currently has no dangerouslySetInnerHTML and escapes all user content, so
// the risk is documented rather than refactored. Token expiry is bounded by
// ACCESS_TOKEN_EXPIRE_MINUTES (default 720).
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('tracker_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default client;
