const API_BASE = window.location.hostname === 'localhost'
  ? 'http://localhost:5000/api'
  : '/api';

const api = {
  async request(method, path, data = null) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    };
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
