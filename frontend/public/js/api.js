const API_BASE = window.location.hostname === 'localhost'
  ? 'http://localhost:5000/api'
  : '/api';

// Centre courant sélectionné (admin uniquement). Injecté dans chaque requête.
let _currentService = null;

function _buildUrl(path) {
  if (!_currentService) return `${API_BASE}${path}`;
  const sep = path.includes('?') ? '&' : '?';
  return `${API_BASE}${path}${sep}service=${encodeURIComponent(_currentService)}`;
}

const api = {
  setService(id) { _currentService = id || null; },
  getService() { return _currentService; },

  async request(method, path, data = null) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    };
    if (data) opts.body = JSON.stringify(data);
    const resp = await fetch(_buildUrl(path), opts);
    const json = await resp.json();
    if (!resp.ok) throw new Error(json.message || 'Erreur serveur');
    return json;
  },

  get:    (p)    => api.request('GET', p),
  post:   (p, d) => api.request('POST', p, d),
  put:    (p, d) => api.request('PUT', p, d),
  delete: (p)    => api.request('DELETE', p),
};
