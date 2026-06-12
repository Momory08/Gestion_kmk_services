const API_BASE = window.location.hostname === 'localhost'
  ? 'http://localhost:5000/api'
  : '/api';

const api = {
  getToken: () => localStorage.getItem('kmk_token'),

  headers() {
    const h = { 'Content-Type': 'application/json' };
    const t = this.getToken();
    if (t) h['Authorization'] = `Bearer ${t}`;
    return h;
  },

  async request(method, path, data = null) {
    const opts = { method, headers: this.headers() };
    if (data) opts.body = JSON.stringify(data);
    const resp = await fetch(`${API_BASE}${path}`, opts);
    const json = await resp.json();
    if (!resp.ok) throw new Error(json.message || 'Erreur serveur');
    return json;
  },

  get:    (p)    => api.request('GET', p),
  post:   (p, d) => api.request('POST', p, d),
  put:    (p, d) => api.request('PUT', p, d),
  delete: (p)    => api.request('DELETE', p),
};
