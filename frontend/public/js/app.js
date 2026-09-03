// ============================================================
// APP STATE
// ============================================================
const App = {
  user: null,
  params: { devise: 'GNF', nomEntreprise: 'KMK Prestation Services' },
  currentPage: null,
  stockAlertes: 0,
  facturesImpayees: 0,
  services: [],          // liste des centres (admin)
  currentService: null,  // centre sélectionné par l'admin (null = consolidé)
};

// L'utilisateur a-t-il accès à ce module ? (admin : tout ; gérant : selon son centre)
function hasModule(mod) {
  if (!App.user || !App.user.service) return true;
  return (App.user.service.modules || []).includes(mod);
}

// Centre "actif" du point de vue de l'écran courant :
//  - gérant : son centre
//  - admin ayant sélectionné un centre : ce centre
//  - admin en vue consolidée : null
function centreCourant() {
  if (App.user && App.user.service) return App.user.service;
  if (App.currentService) return (App.services || []).find(s => s._id === App.currentService) || null;
  return null;
}
// Le centre courant a-t-il ce module ? (vue consolidée admin : oui par défaut)
function moduleCentreCourant(mod) {
  const c = centreCourant();
  return c ? (c.modules || []).includes(mod) : true;
}

// Pages soumises au contrôle de module + la clé de module qui les débloque
const PAGE_MODULE = {
  clients: 'clients', prestations: 'prestations', devis: 'devis', factures: 'factures',
  recettes: 'recettes', depenses: 'depenses', rapports: 'rapports',
  employes: 'employes', stocks: 'stocks',
  apprenants: 'apprenants', planning: 'apprenants', presences: 'apprenants',
};
const pageAutorisee = (page) => !PAGE_MODULE[page] || hasModule(PAGE_MODULE[page]);

// Un admin (non rattaché à un centre) doit choisir un centre à la création
function needsServicePicker() {
  return App.user && App.user.role === 'admin' && !App.user.service && !App.currentService;
}

function serviceOptionsHTML(selected = '') {
  return App.services
    .filter(s => s.actif !== false)
    .map(s => `<option value="${s._id}" ${s._id === selected ? 'selected' : ''}>${s.nom}</option>`)
    .join('');
}

// Champ « Centre » à insérer dans les formulaires de création (admin sans centre courant)
function serviceFieldHTML(id = 'x-service') {
  if (!needsServicePicker()) return '';
  return `<div class="form-group"><label class="form-label">Centre *</label>
    <select class="form-select" id="${id}"><option value="">-- Choisir le centre --</option>${serviceOptionsHTML()}</select></div>`;
}

function serviceFieldValue(id = 'x-service') {
  if (needsServicePicker()) return document.getElementById(id)?.value || '';
  return App.currentService || undefined;
}

// Renseigne body.service pour une création ; renvoie false si le centre manque
function fillService(body, id = 'x-service') {
  const v = serviceFieldValue(id);
  if (needsServicePicker() && !v) { toast('Choisir le centre', 'error'); return false; }
  if (v) body.service = v;
  return true;
}

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
  applyTheme(localStorage.getItem('kmk_theme') || 'light');
  try {
    const { user } = await api.get('/auth/me');
    App.user = user;
    await afterLogin();
    showApp();
  } catch {
    showAuth();
  }
});

// Charge les données communes après authentification
async function afterLogin() {
  App.currentService = null;
  api.setService(null);
  try {
    const { data } = await api.get('/services');
    App.services = data || [];
  } catch { App.services = []; }
  await loadParams();
}

// ============================================================
// THEME
// ============================================================
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('kmk_theme', theme);
  const btn = document.getElementById('theme-toggle');
  if (btn) btn.innerHTML = theme === 'dark'
    ? '<i class="fas fa-sun"></i>'
    : '<i class="fas fa-moon"></i>';
}

function toggleTheme() {
  const current = localStorage.getItem('kmk_theme') || 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

// ============================================================
// AUTH
// ============================================================
async function handleLogin(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button[type=submit]');
  const errEl = document.getElementById('login-error');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Connexion...';
  errEl.style.display = 'none';
  try {
    const { user } = await api.post('/auth/login', {
      email: document.getElementById('login-email').value,
      password: document.getElementById('login-password').value,
    });
    App.user = user;
    await afterLogin();
    showApp();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'flex';
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Se connecter';
  }
}

async function handleForgot(e) {
  e.preventDefault();
  try {
    const { message } = await api.post('/auth/forgotpassword', { email: document.getElementById('forgot-email').value });
    toast(message, 'success');
    showLoginForm();
  } catch (err) { toast(err.message, 'error'); }
}

function showForgotForm() {
  document.getElementById('login-form').style.display = 'none';
  document.getElementById('forgot-form').style.display = 'block';
}
function showLoginForm() {
  document.getElementById('forgot-form').style.display = 'none';
  document.getElementById('login-form').style.display = 'block';
}

async function logout() {
  await api.post('/auth/logout', {}).catch(() => {});
  App.user = null;
  document.getElementById('app').classList.remove('active');
  document.getElementById('auth-screen').style.display = 'flex';
}

// ============================================================
// APP LAYOUT
// ============================================================
function showAuth() {
  document.getElementById('auth-screen').style.display = 'flex';
  document.getElementById('app').classList.remove('active');
}

let _notifInterval;

async function showApp() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app').classList.add('active');
  renderSidebar();
  await loadNotifications();
  clearInterval(_notifInterval);
  _notifInterval = setInterval(loadNotifications, 60000);
  navigateTo('dashboard');
}

async function loadParams() {
  try {
    const { data } = await api.get('/parametres');
    App.params = data;
    const nom = App.user && App.user.service ? App.user.service.nom : data.nomEntreprise;
    document.getElementById('sidebar-company-name').textContent = nom;
    document.title = nom;
    if (data.couleurPrimaire) {
      document.documentElement.style.setProperty('--primary', data.couleurPrimaire);
      document.documentElement.style.setProperty('--sidebar-active', data.couleurPrimaire);
    }
  } catch {}
}

async function loadNotifications() {
  try {
    const wantStocks = hasModule('stocks');
    const [stocks, dash] = await Promise.all([
      wantStocks ? api.get('/stocks?alerteOnly=true') : Promise.resolve({ alertes: 0 }),
      api.get('/dashboard'),
    ]);
    App.stockAlertes = stocks.alertes || 0;
    App.facturesImpayees = dash.data.facturesImpayees || 0;

    const nb = document.getElementById('notif-badge-stock');
    if (nb) nb.textContent = App.stockAlertes > 0 ? App.stockAlertes : '';
    const nf = document.getElementById('notif-badge-factures');
    if (nf) nf.textContent = App.facturesImpayees > 0 ? App.facturesImpayees : '';
  } catch {}
}

// ============================================================
// SIDEBAR
// ============================================================
function renderSidebar() {
  const userInitials = App.user.nom.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  document.getElementById('user-avatar').textContent = userInitials;
  document.getElementById('user-name').textContent = App.user.nom;
  document.getElementById('user-role').textContent = App.user.role === 'admin' ? 'Administrateur' : 'Employé';
  document.getElementById('user-service').textContent =
    App.user.service ? App.user.service.nom : (App.user.role === 'admin' ? 'Tous les centres' : '');

  // Masquer les liens admin si non-admin
  if (App.user.role !== 'admin') {
    document.querySelectorAll('[data-admin]').forEach(el => el.style.display = 'none');
  }

  // Gérant : masquer les modules non activés pour son centre
  Object.keys(PAGE_MODULE).forEach(page => {
    const el = document.querySelector(`.nav-item[data-page="${page}"]`);
    if (el) el.style.display = pageAutorisee(page) ? '' : 'none';
  });

  // Masquer tout titre de section dont plus aucun lien n'est visible
  document.querySelectorAll('.sidebar-nav .nav-section-title').forEach(title => {
    let el = title.nextElementSibling, visible = false;
    while (el && !el.classList.contains('nav-section-title')) {
      if (el.classList.contains('nav-item') && el.style.display !== 'none') visible = true;
      el = el.nextElementSibling;
    }
    title.style.display = visible ? '' : 'none';
  });

  // Sélecteur de centre (admin uniquement)
  const sw = document.getElementById('service-switcher');
  if (sw) {
    if (App.user.role === 'admin' && !App.user.service && App.services.length) {
      sw.innerHTML = `<option value="">🏢 Tous les centres (consolidé)</option>` +
        App.services.map(s => `<option value="${s._id}" ${App.currentService === s._id ? 'selected' : ''}>${s.nom}</option>`).join('');
      sw.style.display = '';
    } else {
      sw.style.display = 'none';
    }
  }
}

window.switchService = (id) => {
  App.currentService = id || null;
  api.setService(App.currentService);
  const sw = document.getElementById('service-switcher');
  if (sw) sw.value = id || '';
  loadNotifications();
  navigateTo(App.currentPage || 'dashboard');
};

function navigateTo(page) {
  App.currentPage = page;
  document.querySelectorAll('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.page === page));
  document.getElementById('topbar-title').textContent = getPageTitle(page);

  // Close sidebar on mobile
  document.querySelector('.sidebar').classList.remove('open');
  document.querySelector('.sidebar-overlay').classList.remove('active');

  const content = document.getElementById('page-content');
  content.innerHTML = '<div class="spinner"></div>';

  const pages = {
    dashboard:   renderDashboard,
    clients:     renderClients,
    prestations: renderPrestations,
    devis:       renderDevis,
    factures:    renderFactures,
    depenses:    renderDepenses,
    recettes:    renderRecettes,
    employes:    renderEmployes,
    stocks:      renderStocks,
    rapports:    renderRapports,
    journal:     renderJournal,
    parametres:  renderParametres,
    users:       renderUsers,
    services:    renderServices,
    apprenants:  renderApprenants,
    planning:    renderPlanning,
    presences:   renderPresences,
  };

  // Garde-fou : un gérant ne peut pas ouvrir un module non autorisé
  if (!pageAutorisee(page)) {
    content.innerHTML = '<div class="empty-state"><i class="fas fa-lock"></i><p>Module non disponible pour votre centre</p></div>';
    return;
  }

  const fn = pages[page];
  if (fn) {
    Promise.resolve()
      .then(() => fn(content))
      .catch(err => {
        content.innerHTML = `<div class="alert alert-danger"><i class="fas fa-exclamation-circle"></i> ${err.message || err}</div>
          <p style="margin-top:.5rem;color:var(--text-muted);font-size:.85rem">Si l'erreur mentionne « no such table » ou « service », la base n'est pas encore migrée : lancer <code>npm run db:migrate</code> puis <code>npm run seed</code> côté backend.</p>`;
      });
  } else {
    content.innerHTML = '<div class="empty-state"><i class="fas fa-tools"></i><p>Page en construction</p></div>';
  }
}

function getPageTitle(page) {
  const t = {
    dashboard:   'Tableau de bord',
    services:    'Gestion des Centres',
    clients:     'Gestion des Clients',
    prestations: 'Catalogue des Prestations',
    devis:       'Devis & Proformas',
    factures:    'Gestion des Factures',
    depenses:    'Gestion des Dépenses',
    recettes:    'Gestion des Recettes',
    employes:    'Gestion des Employés',
    stocks:      'Gestion des Stocks',
    rapports:    'Rapports & Statistiques',
    journal:     "Journal d'Activité",
    parametres:  'Paramètres',
    users:       'Gestion des Utilisateurs',
    apprenants:  'Apprenants',
    planning:    'Emploi du temps',
    presences:   'Feuille de présence',
  };
  return t[page] || (typeof pageLabels !== 'undefined' && pageLabels[page]) || page;
}

// Sidebar toggle
function toggleSidebar() {
  document.querySelector('.sidebar').classList.toggle('open');
  document.querySelector('.sidebar-overlay').classList.toggle('active');
}

// ============================================================
// DASHBOARD
// ============================================================
async function renderDashboard(container) {
  try {
    const { data } = await api.get('/dashboard');
    const d = App.params.devise || 'FCFA';

    container.innerHTML = `
      <div class="page-header">
        <h1>Tableau de bord${data.consolide ? ' — Consolidé' : (App.currentService ? ' — ' + (App.services.find(s => s._id === App.currentService)?.nom || '') : '')}</h1>
        <span style="color:var(--text-muted);font-size:.875rem"><i class="fas fa-calendar-alt"></i> ${formatDate(new Date(), { weekday:'long', year:'numeric', month:'long', day:'numeric' })}</span>
      </div>

      ${(data.parService && data.parService.length) ? `
      <div class="card" style="margin-bottom:1.5rem">
        <div class="card-header"><i class="fas fa-building"></i> Vue par centre — ce mois</div>
        <div class="table-responsive"><table>
          <thead><tr><th>Centre</th><th>Recettes</th><th>Dépenses</th><th>Bénéfice</th><th>Solde cumulé</th><th></th></tr></thead>
          <tbody>
            ${data.parService.map(p => `
              <tr>
                <td><strong>${p.service.nom}</strong> <span class="badge badge-secondary">${p.service.prefixe}</span></td>
                <td class="text-success">${formatMoney(p.recettesMois, d)}</td>
                <td class="text-danger">${formatMoney(p.depensesMois, d)}</td>
                <td style="color:${p.beneficeMois >= 0 ? 'var(--success)' : 'var(--danger)'};font-weight:700">${formatMoney(p.beneficeMois, d)}</td>
                <td style="font-weight:700">${formatMoney(p.soldeCumule, d)}</td>
                <td><button class="btn btn-sm btn-outline-primary" onclick="switchService('${p.service._id}')">Voir <i class="fas fa-arrow-right"></i></button></td>
              </tr>`).join('')}
          </tbody>
        </table></div>
      </div>` : ''}

      ${data.soldeCumule !== undefined && !data.consolide ? `
      <div class="stat-card" style="margin-bottom:1.5rem;border-left:4px solid var(--primary)">
        <div class="stat-icon" style="background:rgba(13,110,253,.12);color:var(--primary)"><i class="fas fa-piggy-bank"></i></div>
        <div class="stat-info"><div class="stat-value">${formatMoney(data.soldeCumule, d)}</div><div class="stat-label">Solde cumulé du centre (recettes − dépenses, tout l'historique)</div></div>
      </div>` : ''}

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem;margin-bottom:1.5rem">
        ${moduleCentreCourant('clients') ? statCard('fa-users','Clients',data.totalClients,'','#4f46e5','rgba(79,70,229,.12)') : ''}
        ${moduleCentreCourant('factures') ? statCard('fa-file-invoice','Factures payées',data.totalFactures,'','#0d6efd','rgba(13,110,253,.12)') : ''}
        ${moduleCentreCourant('factures') ? statCard('fa-exclamation-circle','Impayées',data.facturesImpayees,'','#dc3545','rgba(220,53,69,.12)') : ''}
        ${statCard('fa-arrow-up','Recettes du jour',formatMoney(data.recettesJour,d),'','#28a745','rgba(40,167,69,.12)')}
        ${statCard('fa-arrow-down','Dépenses du jour',formatMoney(data.depensesJour,d),'','#dc3545','rgba(220,53,69,.12)')}
        ${statCard('fa-chart-line','Bénéfice du jour',formatMoney(data.beneficeJour,d),data.beneficeJour >= 0 ? '↑' : '↓', data.beneficeJour >= 0 ? '#28a745' : '#dc3545', data.beneficeJour >= 0 ? 'rgba(40,167,69,.12)' : 'rgba(220,53,69,.12)')}
        ${statCard('fa-coins','Recettes du mois',formatMoney(data.recettesMois,d),'','#17a2b8','rgba(23,162,184,.12)')}
        ${statCard('fa-wallet','Bénéfice du mois',formatMoney(data.beneficeMois,d),'', data.beneficeMois >= 0 ? '#28a745' : '#dc3545', data.beneficeMois >= 0 ? 'rgba(40,167,69,.12)' : 'rgba(220,53,69,.12)')}
        ${data.apprenantsActifs !== undefined ? statCard('fa-user-graduate','Apprenants actifs',data.apprenantsActifs,'','#6f42c1','rgba(111,66,193,.12)') : ''}
        ${data.seancesSemaine !== undefined ? statCard('fa-clipboard-check','Séances cette semaine',data.seancesSemaine,'','#0dcaf0','rgba(13,202,240,.12)') : ''}
      </div>

      <div style="display:grid;grid-template-columns:2fr 1fr;gap:1rem;flex-wrap:wrap">
        <div class="card">
          <div class="card-header">Évolution mensuelle</div>
          <div class="card-body">
            <div class="chart-container"><canvas id="chart-mensuel"></canvas></div>
          </div>
        </div>
        <div class="card">
          <div class="card-header">Résumé du mois</div>
          <div class="card-body">
            <div style="display:flex;flex-direction:column;gap:1rem">
              <div class="stat-card" style="border-left:4px solid #28a745">
                <div class="stat-icon" style="background:rgba(40,167,69,.12);color:#28a745"><i class="fas fa-arrow-up"></i></div>
                <div class="stat-info"><div class="stat-value" style="font-size:1.1rem">${formatMoney(data.recettesMois,d)}</div><div class="stat-label">Total Recettes</div></div>
              </div>
              <div class="stat-card" style="border-left:4px solid #dc3545">
                <div class="stat-icon" style="background:rgba(220,53,69,.12);color:#dc3545"><i class="fas fa-arrow-down"></i></div>
                <div class="stat-info"><div class="stat-value" style="font-size:1.1rem">${formatMoney(data.depensesMois,d)}</div><div class="stat-label">Total Dépenses</div></div>
              </div>
              <div class="stat-card" style="border-left:4px solid ${data.beneficeMois >= 0 ? '#28a745' : '#dc3545'}">
                <div class="stat-icon" style="background:rgba(13,110,253,.12);color:var(--primary)"><i class="fas fa-chart-pie"></i></div>
                <div class="stat-info"><div class="stat-value" style="font-size:1.1rem;color:${data.beneficeMois >= 0 ? '#28a745' : '#dc3545'}">${formatMoney(data.beneficeMois,d)}</div><div class="stat-label">Bénéfice Net</div></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Render chart
    if (data.statsParMois && data.statsParMois.length) {
      const mois = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
      const labels = data.statsParMois.map(s => `${mois[s._id.mois - 1]} ${s._id.annee}`);
      const recettes = data.statsParMois.map(s => s.recettes || 0);

      new Chart(document.getElementById('chart-mensuel'), {
        type: 'bar',
        data: {
          labels,
          datasets: [{ label: 'Recettes', data: recettes, backgroundColor: 'rgba(13,110,253,.7)', borderRadius: 6 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: v => v.toLocaleString('fr-FR') } } } }
      });
    }
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger"><i class="fas fa-exclamation-circle"></i> ${err.message}</div>`;
  }
}

function statCard(icon, label, value, change, color, bg) {
  return `
    <div class="stat-card">
      <div class="stat-icon" style="background:${bg};color:${color}"><i class="fas ${icon}"></i></div>
      <div class="stat-info">
        <div class="stat-value" style="color:${color}">${value}</div>
        <div class="stat-label">${label}</div>
        ${change ? `<div class="stat-change" style="color:${color}">${change}</div>` : ''}
      </div>
    </div>`;
}

// ============================================================
// CLIENTS
// ============================================================
async function renderClients(container) {
  let page = 1, search = '';

  async function load() {
    const qs = `?page=${page}&limit=15${search ? '&search=' + encodeURIComponent(search) : ''}`;
    const { data, total, pages } = await api.get('/clients' + qs);

    container.innerHTML = `
      <div class="page-header">
        <h1>Clients <span style="font-size:.9rem;font-weight:400;color:var(--text-muted)">(${total})</span></h1>
        <button class="btn btn-primary" onclick="openClientModal()"><i class="fas fa-plus"></i> Nouveau Client</button>
      </div>
      <div class="card">
        <div class="card-header">
          <div class="search-box"><i class="fas fa-search"></i><input id="client-search" class="form-control" placeholder="Rechercher..." value="${search}"></div>
        </div>
        <div class="table-responsive">
          <table>
            <thead><tr><th>Nom</th><th>Téléphone</th><th>Email</th><th>Adresse</th><th>Inscription</th><th>Actions</th></tr></thead>
            <tbody id="clients-tbody">
              ${data.length ? data.map(c => `
                <tr>
                  <td><strong>${c.nom}</strong>${c.entreprise ? `<br><small class="text-muted">${c.entreprise}</small>` : ''}</td>
                  <td>${c.telephone}</td>
                  <td>${c.email || '-'}</td>
                  <td>${c.adresse || '-'}</td>
                  <td>${formatDate(c.createdAt)}</td>
                  <td>
                    <div class="d-flex gap-2">
                      <button class="btn btn-sm btn-outline-primary" onclick="openClientModal('${c._id}')"><i class="fas fa-edit"></i></button>
                      <button class="btn btn-sm btn-danger" onclick="deleteClient('${c._id}','${c.nom}')"><i class="fas fa-trash"></i></button>
                    </div>
                  </td>
                </tr>`).join('') : '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-users"></i><p>Aucun client</p></div></td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-body" style="display:flex;justify-content:flex-end">
          <div id="clients-pagination" class="pagination"></div>
        </div>
      </div>
    `;

    renderPagination('clients-pagination', page, pages, (p) => { page = p; load(); });

    document.getElementById('client-search').addEventListener('input', debounce(e => {
      search = e.target.value; page = 1; load();
    }));
  }

  await load();
}

window.openClientModal = async (id = null) => {
  let client = {};
  if (id) {
    const { data } = await api.get(`/clients/${id}`);
    client = data;
  }
  openModal('Client', `
    ${id ? '' : serviceFieldHTML('c-service')}
    <div class="form-group"><label class="form-label">Nom *</label><input class="form-control" id="c-nom" value="${client.nom || ''}"></div>
    <div class="form-group"><label class="form-label">Téléphone *</label><input class="form-control" id="c-tel" value="${client.telephone || ''}"></div>
    <div class="form-group"><label class="form-label">Email</label><input class="form-control" id="c-email" type="email" value="${client.email || ''}"></div>
    <div class="form-group"><label class="form-label">Entreprise</label><input class="form-control" id="c-entreprise" value="${client.entreprise || ''}"></div>
    <div class="form-group"><label class="form-label">Adresse</label><textarea class="form-control" id="c-adresse" rows="2">${client.adresse || ''}</textarea></div>
    <div class="form-group"><label class="form-label">Notes</label><textarea class="form-control" id="c-notes" rows="2">${client.notes || ''}</textarea></div>
  `, async () => {
    const body = {
      nom: document.getElementById('c-nom').value,
      telephone: document.getElementById('c-tel').value,
      email: document.getElementById('c-email').value,
      entreprise: document.getElementById('c-entreprise').value,
      adresse: document.getElementById('c-adresse').value,
      notes: document.getElementById('c-notes').value,
    };
    if (!body.nom || !body.telephone) { toast('Nom et téléphone requis', 'error'); return false; }
    if (!id && !fillService(body, 'c-service')) return false;
    if (id) await api.put(`/clients/${id}`, body);
    else await api.post('/clients', body);
    toast(id ? 'Client modifié' : 'Client créé', 'success');
    navigateTo('clients');
  });
};

window.deleteClient = async (id, nom) => {
  if (!confirm(`Supprimer ${nom} ?`)) return;
  try { await api.delete(`/clients/${id}`); toast('Client supprimé'); navigateTo('clients'); }
  catch (e) { toast(e.message, 'error'); }
};

// ============================================================
// PRESTATIONS
// ============================================================
async function renderPrestations(container) {
  const { data } = await api.get('/prestations');
  const isAdmin = App.user.role === 'admin';

  container.innerHTML = `
    <div class="page-header">
      <h1>Catalogue</h1>
      ${isAdmin ? `<button class="btn btn-primary" onclick="openPrestationModal()"><i class="fas fa-plus"></i> Nouvelle Prestation</button>` : ''}
    </div>
    <div class="card">
      <div class="table-responsive">
        <table>
          <thead><tr><th>Nom</th><th>Catégorie</th><th>Prix Unitaire</th><th>Unité</th>${isAdmin ? '<th>Actions</th>' : ''}</tr></thead>
          <tbody>
            ${data.map(p => `
              <tr>
                <td><strong>${p.nom}</strong>${p.description ? `<br><small class="text-muted">${p.description}</small>` : ''}</td>
                <td><span class="badge badge-primary">${categorieLabels[p.categorie] || p.categorie}</span></td>
                <td class="fw-bold text-primary">${formatMoney(p.prixUnitaire, App.params.devise)}</td>
                <td>${p.unite}</td>
                ${isAdmin ? `<td><div class="d-flex gap-2">
                  <button class="btn btn-sm btn-outline-primary" onclick="openPrestationModal('${p._id}')"><i class="fas fa-edit"></i></button>
                  <button class="btn btn-sm btn-danger" onclick="deletePrestation('${p._id}','${p.nom}')"><i class="fas fa-trash"></i></button>
                </div></td>` : ''}
              </tr>`).join('') || '<tr><td colspan="5"><div class="empty-state"><i class="fas fa-concierge-bell"></i><p>Aucune prestation</p></div></td></tr>'}
          </tbody>
        </table>
      </div>
    </div>`;
}

window.openPrestationModal = async (id = null) => {
  let p = {};
  if (id) { const { data } = await api.get(`/prestations`); p = data.find(x => x._id === id) || {}; }
  const cats = Object.entries(categorieLabels).map(([v, l]) => `<option value="${v}" ${p.categorie === v ? 'selected' : ''}>${l}</option>`).join('');
  openModal('Prestation', `
    ${id ? '' : serviceFieldHTML('p-service')}
    <div class="form-group"><label class="form-label">Nom *</label><input class="form-control" id="p-nom" value="${p.nom || ''}"></div>
    <div class="form-group"><label class="form-label">Catégorie *</label><select class="form-select" id="p-cat"><option value="">-- Choisir --</option>${cats}</select></div>
    <div class="form-group"><label class="form-label">Prix Unitaire *</label><input class="form-control" id="p-prix" type="number" value="${p.prixUnitaire || ''}"></div>
    <div class="form-group"><label class="form-label">Unité</label><input class="form-control" id="p-unite" value="${p.unite || 'forfait'}"></div>
    <div class="form-group"><label class="form-label">Description</label><textarea class="form-control" id="p-desc" rows="2">${p.description || ''}</textarea></div>
  `, async () => {
    const body = { nom: document.getElementById('p-nom').value, categorie: document.getElementById('p-cat').value, prixUnitaire: +document.getElementById('p-prix').value, unite: document.getElementById('p-unite').value, description: document.getElementById('p-desc').value };
    if (!body.nom || !body.categorie || !body.prixUnitaire) { toast('Champs requis manquants', 'error'); return false; }
    if (!id && !fillService(body, 'p-service')) return false;
    if (id) await api.put(`/prestations/${id}`, body);
    else await api.post('/prestations', body);
    toast(id ? 'Prestation modifiée' : 'Prestation créée', 'success');
    navigateTo('prestations');
  });
};

window.deletePrestation = async (id, nom) => {
  if (!confirm(`Supprimer "${nom}" ?`)) return;
  try { await api.delete(`/prestations/${id}`); toast('Prestation supprimée'); navigateTo('prestations'); }
  catch (e) { toast(e.message, 'error'); }
};

// ============================================================
// FACTURES
// ============================================================
async function renderFactures(container) {
  let page = 1, statut = '';

  async function load() {
    const qs = `?page=${page}&limit=15${statut ? '&statut=' + statut : ''}`;
    const { data, total, pages } = await api.get('/factures' + qs);

    container.innerHTML = `
      <div class="page-header">
        <h1>Factures <span style="font-size:.9rem;font-weight:400;color:var(--text-muted)">(${total})</span></h1>
        <button class="btn btn-primary" onclick="openFactureModal()"><i class="fas fa-plus"></i> Nouvelle Facture</button>
      </div>
      <div class="card">
        <div class="card-header">
          <select class="form-select" style="width:180px" id="facture-statut">
            <option value="">Tous les statuts</option>
            <option value="brouillon" ${statut==='brouillon'?'selected':''}>Brouillon</option>
            <option value="envoyee" ${statut==='envoyee'?'selected':''}>Envoyée</option>
            <option value="payee" ${statut==='payee'?'selected':''}>Payée</option>
            <option value="annulee" ${statut==='annulee'?'selected':''}>Annulée</option>
          </select>
        </div>
        <div class="table-responsive">
          <table>
            <thead><tr><th>N° Facture</th><th>Client</th><th>Date</th><th>Total</th><th>Statut</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.map(f => {
                const reste = f.total - (f.montantPaye || 0);
                const pct = f.total > 0 ? Math.round((f.montantPaye || 0) / f.total * 100) : 0;
                return `
                <tr>
                  <td class="fw-bold">${f.numero}</td>
                  <td>${f.client?.nom || '-'}</td>
                  <td>${formatDate(f.createdAt)}</td>
                  <td>
                    <div class="fw-bold text-primary">${formatMoney(f.total, App.params.devise)}</div>
                    ${f.montantPaye > 0 && f.statut !== 'payee' ? `
                      <div style="font-size:.72rem;color:var(--success)">Payé : ${formatMoney(f.montantPaye, App.params.devise)}</div>
                      <div style="height:4px;background:var(--border-color);border-radius:2px;margin-top:3px">
                        <div style="height:100%;width:${pct}%;background:var(--success);border-radius:2px"></div>
                      </div>` : ''}
                  </td>
                  <td>${statusBadge(f.statut)}</td>
                  <td>
                    <div class="d-flex gap-2">
                      <a href="${API_BASE.replace('/api','')}/api/factures/${f._id}/pdf" target="_blank" class="btn btn-sm btn-success" title="PDF"><i class="fas fa-file-pdf"></i></a>
                      ${f.statut !== 'payee' && f.statut !== 'annulee' ? `<button class="btn btn-sm btn-warning" onclick="openPaiementModal('${f._id}','${f.numero}',${f.total},${f.montantPaye || 0})" title="Enregistrer un paiement"><i class="fas fa-money-bill-wave"></i></button>` : ''}
                      ${f.statut !== 'payee' ? `<button class="btn btn-sm btn-danger" onclick="deleteFacture('${f._id}','${f.numero}')"><i class="fas fa-trash"></i></button>` : ''}
                    </div>
                  </td>
                </tr>`;
              }).join('') || '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-file-invoice"></i><p>Aucune facture</p></div></td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-body" style="display:flex;justify-content:flex-end">
          <div id="factures-pagination" class="pagination"></div>
        </div>
      </div>`;

    renderPagination('factures-pagination', page, pages, p => { page = p; load(); });
    document.getElementById('facture-statut').addEventListener('change', e => { statut = e.target.value; page = 1; load(); });
  }
  await load();
}

window.openPaiementModal = async (factureId, numero, total, montantPaye) => {
  const { data: facture } = await api.get(`/factures/${factureId}`);
  const paiements = facture.paiements || [];
  const devise = App.params.devise;
  const reste = total - montantPaye;
  const pct = total > 0 ? Math.round(montantPaye / total * 100) : 0;
  const modeLabels = { especes: 'Espèces', virement: 'Virement', mobile_money: 'Mobile Money', cheque: 'Chèque' };

  const historiqueHTML = paiements.length ? `
    <div style="margin-bottom:1rem">
      <strong style="font-size:.85rem">Paiements enregistrés</strong>
      <table style="width:100%;font-size:.8rem;margin-top:.5rem;border-collapse:collapse">
        <thead><tr style="background:var(--body-bg)"><th style="padding:.3rem .5rem;text-align:left">Date</th><th>Montant</th><th>Mode</th><th>Note</th><th></th></tr></thead>
        <tbody>
          ${paiements.map(p => `
            <tr style="border-top:1px solid var(--border-color)">
              <td style="padding:.35rem .5rem">${formatDate(p.date)}</td>
              <td class="fw-bold" style="color:var(--success)">${formatMoney(p.montant, devise)}</td>
              <td>${modeLabels[p.modePaiement] || p.modePaiement}</td>
              <td style="color:var(--text-muted)">${p.note || '-'}</td>
              <td><button class="btn btn-sm btn-danger" style="padding:.15rem .4rem;font-size:.7rem" onclick="deletePaiementFacture('${factureId}','${p._id}')"><i class="fas fa-times"></i></button></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>` : '';

  openModal(`Paiement — ${numero}`, `
    <div style="background:var(--body-bg);border-radius:8px;padding:.75rem 1rem;margin-bottom:1rem">
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.5rem;text-align:center;margin-bottom:.5rem">
        <div><div style="font-size:.7rem;color:var(--text-muted)">Total facture</div><div style="font-weight:700;color:var(--primary)">${formatMoney(total, devise)}</div></div>
        <div><div style="font-size:.7rem;color:var(--text-muted)">Déjà payé</div><div style="font-weight:700;color:var(--success)">${formatMoney(montantPaye, devise)}</div></div>
        <div><div style="font-size:.7rem;color:var(--text-muted)">Reste à payer</div><div style="font-weight:700;color:var(--danger)">${formatMoney(reste, devise)}</div></div>
      </div>
      <div style="height:6px;background:var(--border-color);border-radius:3px;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:var(--success);border-radius:3px"></div>
      </div>
    </div>
    ${historiqueHTML}
    <hr>
    <strong style="font-size:.85rem">Enregistrer un paiement</strong>
    <div style="margin-top:.75rem">
      <div class="form-group"><label class="form-label">Montant *</label>
        <input class="form-control" id="p-montant" type="number" min="1" max="${reste}" placeholder="Montant reçu">
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
        <div class="form-group"><label class="form-label">Date *</label>
          <input class="form-control" id="p-date" type="date" value="${new Date().toISOString().slice(0,10)}">
        </div>
        <div class="form-group"><label class="form-label">Mode de paiement</label>
          <select class="form-select" id="p-mode">
            <option value="especes">Espèces</option>
            <option value="virement">Virement</option>
            <option value="mobile_money">Mobile Money</option>
            <option value="cheque">Chèque</option>
          </select>
        </div>
      </div>
      <div class="form-group"><label class="form-label">Note</label>
        <input class="form-control" id="p-note" placeholder="Optionnel">
      </div>
    </div>
  `, async () => {
    const montant = +document.getElementById('p-montant').value;
    if (!montant || montant <= 0) { toast('Montant invalide', 'error'); return false; }
    await api.post(`/factures/${factureId}/paiements`, {
      montant,
      date: document.getElementById('p-date').value,
      modePaiement: document.getElementById('p-mode').value,
      note: document.getElementById('p-note').value,
    });
    toast('Paiement enregistré', 'success');
    navigateTo('factures');
  }, 'lg');
};

window.deletePaiementFacture = async (factureId, paiementId) => {
  if (!confirm('Supprimer ce paiement ?')) return;
  try {
    await api.delete(`/factures/${factureId}/paiements/${paiementId}`);
    toast('Paiement supprimé', 'success');
    closeModal();
    navigateTo('factures');
  } catch (e) { toast(e.message, 'error'); }
};

window.deleteFacture = async (id, num) => {
  if (!confirm(`Supprimer la facture ${num} ?`)) return;
  try { await api.delete(`/factures/${id}`); toast('Facture supprimée'); navigateTo('factures'); }
  catch (e) { toast(e.message, 'error'); }
};

window.openFactureModal = async () => {
  const [clientsRes, prestationsRes] = await Promise.all([api.get('/clients'), api.get('/prestations')]);
  const clients = clientsRes.data;
  const prestations = prestationsRes.data;

  const clientOpts = clients.map(c => `<option value="${c._id}">${c.nom}</option>`).join('');
  const prestOpts = prestations.map(p => `<option value="${p._id}" data-prix="${p.prixUnitaire}">${p.nom} - ${formatMoney(p.prixUnitaire, App.params.devise)}</option>`).join('');

  openModal('Nouvelle Facture', `
    ${serviceFieldHTML('f-service')}
    <div class="form-group"><label class="form-label">Client *</label><select class="form-select" id="f-client"><option value="">-- Choisir client --</option>${clientOpts}</select></div>
    <div class="form-group"><label class="form-label">Date d'échéance</label><input class="form-control" id="f-echeance" type="date"></div>
    <hr>
    <div class="d-flex justify-content-between align-items-center mb-3">
      <strong>Lignes de facturation</strong>
      <button class="btn btn-sm btn-outline-primary" onclick="addLigneFacture()"><i class="fas fa-plus"></i> Ajouter</button>
    </div>
    <div id="facture-lignes"></div>
    <hr>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Remise (%)</label><input class="form-control" id="f-remise" type="number" value="0" min="0" max="100" oninput="calcFactureTotal()"></div>
      <div class="form-group"><label class="form-label">TVA (%)</label><input class="form-control" id="f-tva" type="number" value="0" min="0" oninput="calcFactureTotal()"></div>
    </div>
    <div class="form-group"><label class="form-label">Notes</label><textarea class="form-control" id="f-notes" rows="2"></textarea></div>
    <div class="card" style="padding:1rem;text-align:right">
      <div id="facture-total-display" style="font-size:1.2rem;font-weight:800;color:var(--primary)">Total : 0 ${App.params.devise}</div>
    </div>
  `, async () => {
    const ligneEls = document.querySelectorAll('.facture-ligne');
    const lignes = [...ligneEls].map(el => ({
      designation: el.querySelector('.ligne-designation').value,
      quantite: +el.querySelector('.ligne-qte').value,
      prixUnitaire: +el.querySelector('.ligne-prix').value,
    })).filter(l => l.designation && l.quantite > 0 && l.prixUnitaire > 0);

    const clientId = document.getElementById('f-client').value;
    if (!clientId) { toast('Sélectionner un client', 'error'); return false; }
    if (!lignes.length) { toast('Ajouter au moins une ligne', 'error'); return false; }

    const body = {
      client: clientId,
      lignes,
      remise: +document.getElementById('f-remise').value,
      tva: +document.getElementById('f-tva').value,
      notes: document.getElementById('f-notes').value,
      dateEcheance: document.getElementById('f-echeance').value || null,
    };
    if (!fillService(body, 'f-service')) return false;
    await api.post('/factures', body);
    toast('Facture créée', 'success');
    navigateTo('factures');
  }, 'lg');

  // Store prestations for later use
  window._prestOptions = prestOpts;
  addLigneFacture();
};

window.addLigneFacture = () => {
  const container = document.getElementById('facture-lignes');
  const idx = container.children.length;
  const div = document.createElement('div');
  div.className = 'facture-ligne';
  div.style.cssText = 'display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:.5rem;margin-bottom:.5rem;align-items:end';
  div.innerHTML = `
    <div><label class="form-label" style="font-size:.75rem">Désignation</label><input class="form-control ligne-designation" placeholder="Description du service" oninput="calcFactureTotal()"></div>
    <div><label class="form-label" style="font-size:.75rem">Qté</label><input class="form-control ligne-qte" type="number" value="1" min="1" oninput="calcFactureTotal()"></div>
    <div><label class="form-label" style="font-size:.75rem">Prix U.</label><input class="form-control ligne-prix" type="number" value="0" min="0" oninput="calcFactureTotal()"></div>
    <button class="btn btn-sm btn-danger" style="margin-top:1.5rem" onclick="this.closest('.facture-ligne').remove();calcFactureTotal()"><i class="fas fa-times"></i></button>
  `;
  container.appendChild(div);
};

window.calcFactureTotal = () => {
  const lignes = document.querySelectorAll('.facture-ligne');
  let sousTotal = 0;
  lignes.forEach(l => {
    const q = +l.querySelector('.ligne-qte').value || 0;
    const p = +l.querySelector('.ligne-prix').value || 0;
    sousTotal += q * p;
  });
  const remise = +document.getElementById('f-remise')?.value || 0;
  const tva = +document.getElementById('f-tva')?.value || 0;
  const apresRemise = sousTotal - (sousTotal * remise / 100);
  const total = apresRemise + (apresRemise * tva / 100);
  const el = document.getElementById('facture-total-display');
  if (el) el.textContent = `Total : ${formatMoney(total, App.params.devise)}`;
};

// ============================================================
// DEVIS / PROFORMA
// ============================================================
async function renderDevis(container) {
  let page = 1, statut = '';

  async function load() {
    const qs = `?page=${page}&limit=15${statut ? '&statut=' + statut : ''}`;
    const { data, total, pages } = await api.get('/devis' + qs);
    const d = App.params.devise;

    container.innerHTML = `
      <div class="page-header">
        <h1>Devis / Proformas <span style="font-size:.9rem;font-weight:400;color:var(--text-muted)">(${total})</span></h1>
        <button class="btn btn-primary" onclick="openDevisModal()"><i class="fas fa-plus"></i> Nouveau Devis</button>
      </div>
      <div class="card">
        <div class="card-header">
          <select class="form-select" style="width:180px" id="devis-statut">
            <option value="">Tous les statuts</option>
            <option value="brouillon" ${statut==='brouillon'?'selected':''}>Brouillon</option>
            <option value="envoye" ${statut==='envoye'?'selected':''}>Envoyé</option>
            <option value="accepte" ${statut==='accepte'?'selected':''}>Accepté</option>
            <option value="refuse" ${statut==='refuse'?'selected':''}>Refusé</option>
            <option value="converti" ${statut==='converti'?'selected':''}>Converti</option>
          </select>
        </div>
        <div class="table-responsive">
          <table>
            <thead><tr><th>N° Devis</th><th>Client</th><th>Date</th><th>Validité</th><th>Total</th><th>Statut</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.map(dv => {
                const dateValidite = new Date(dv.createdAt);
                dateValidite.setDate(dateValidite.getDate() + (dv.validiteJours || 30));
                const expire = dateValidite < new Date() && !['converti','refuse'].includes(dv.statut);
                return `
                <tr>
                  <td class="fw-bold">${dv.numero}</td>
                  <td>${dv.client?.nom || '-'}</td>
                  <td>${formatDate(dv.createdAt)}</td>
                  <td style="color:${expire ? 'var(--danger)' : 'inherit'}">${formatDate(dateValidite)}${expire ? ' <span class="badge badge-danger">Expiré</span>' : ''}</td>
                  <td class="fw-bold text-primary">${formatMoney(dv.total, d)}</td>
                  <td>${statusBadge(dv.statut)}</td>
                  <td>
                    <div class="d-flex gap-2 flex-wrap">
                      <a href="${API_BASE.replace('/api','')}/api/devis/${dv._id}/pdf" target="_blank" class="btn btn-sm btn-outline-secondary" title="PDF"><i class="fas fa-file-pdf"></i></a>
                      ${dv.statut === 'brouillon' ? `<button class="btn btn-sm btn-primary" onclick="updateDevisStatut('${dv._id}','envoye')" title="Marquer envoyé"><i class="fas fa-paper-plane"></i></button>` : ''}
                      ${dv.statut === 'envoye' ? `
                        <button class="btn btn-sm btn-success" onclick="updateDevisStatut('${dv._id}','accepte')" title="Accepté"><i class="fas fa-thumbs-up"></i></button>
                        <button class="btn btn-sm btn-danger" onclick="updateDevisStatut('${dv._id}','refuse')" title="Refusé"><i class="fas fa-thumbs-down"></i></button>` : ''}
                      ${['envoye','accepte'].includes(dv.statut) ? `<button class="btn btn-sm btn-warning" onclick="convertDevisEnFacture('${dv._id}','${dv.numero}')" title="Convertir en facture"><i class="fas fa-file-invoice"></i></button>` : ''}
                      ${dv.statut === 'converti' ? `<span style="font-size:.75rem;color:var(--text-muted)"><i class="fas fa-check-circle text-success"></i> Facturé</span>` : ''}
                      ${['brouillon','refuse'].includes(dv.statut) ? `<button class="btn btn-sm btn-danger" onclick="deleteDevis('${dv._id}','${dv.numero}')"><i class="fas fa-trash"></i></button>` : ''}
                    </div>
                  </td>
                </tr>`;
              }).join('') || '<tr><td colspan="7"><div class="empty-state"><i class="fas fa-file-alt"></i><p>Aucun devis</p></div></td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-body" style="display:flex;justify-content:flex-end">
          <div id="devis-pagination" class="pagination"></div>
        </div>
      </div>`;

    renderPagination('devis-pagination', page, pages, p => { page = p; load(); });
    document.getElementById('devis-statut').addEventListener('change', e => { statut = e.target.value; page = 1; load(); });
  }
  await load();
}

window.openDevisModal = async () => {
  const [clientsRes, prestationsRes] = await Promise.all([api.get('/clients'), api.get('/prestations')]);
  const clients = clientsRes.data;
  const clientOpts = clients.map(c => `<option value="${c._id}">${c.nom}</option>`).join('');
  const prestOpts = prestationsRes.data.map(p => `<option value="${p._id}" data-prix="${p.prixUnitaire}">${p.nom} — ${formatMoney(p.prixUnitaire, App.params.devise)}</option>`).join('');

  openModal('Nouveau Devis / Proforma', `
    ${serviceFieldHTML('dv-service')}
    <div class="form-group"><label class="form-label">Client *</label>
      <select class="form-select" id="dv-client"><option value="">— Choisir client —</option>${clientOpts}</select>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Remise (%)</label><input class="form-control" id="dv-remise" type="number" value="0" min="0" max="100" oninput="calcDevisTotal()"></div>
      <div class="form-group"><label class="form-label">TVA (%)</label><input class="form-control" id="dv-tva" type="number" value="0" min="0" oninput="calcDevisTotal()"></div>
    </div>
    <div class="form-group"><label class="form-label">Validité (jours)</label>
      <input class="form-control" id="dv-validite" type="number" value="30" min="1">
    </div>
    <hr>
    <div class="d-flex justify-content-between align-items-center mb-3">
      <strong>Lignes du devis</strong>
      <button class="btn btn-sm btn-outline-primary" onclick="addLigneDevis()"><i class="fas fa-plus"></i> Ajouter</button>
    </div>
    <div id="devis-lignes"></div>
    <div class="form-group"><label class="form-label">Notes</label><textarea class="form-control" id="dv-notes" rows="2"></textarea></div>
    <div class="card" style="padding:1rem;text-align:right">
      <div id="devis-total-display" style="font-size:1.2rem;font-weight:800;color:#198754">Total : 0 ${App.params.devise}</div>
    </div>
  `, async () => {
    const ligneEls = document.querySelectorAll('.devis-ligne');
    const lignes = [...ligneEls].map(el => ({
      designation: el.querySelector('.dv-designation').value,
      quantite: +el.querySelector('.dv-qte').value,
      prixUnitaire: +el.querySelector('.dv-prix').value,
    })).filter(l => l.designation && l.quantite > 0 && l.prixUnitaire > 0);

    const clientId = document.getElementById('dv-client').value;
    if (!clientId) { toast('Sélectionner un client', 'error'); return false; }
    if (!lignes.length) { toast('Ajouter au moins une ligne', 'error'); return false; }

    const body = {
      client: clientId,
      lignes,
      remise: +document.getElementById('dv-remise').value,
      tva: +document.getElementById('dv-tva').value,
      validiteJours: +document.getElementById('dv-validite').value || 30,
      notes: document.getElementById('dv-notes').value,
    };
    if (!fillService(body, 'dv-service')) return false;
    await api.post('/devis', body);
    toast('Devis créé', 'success');
    navigateTo('devis');
  }, 'lg');

  window._prestOptionsDevis = prestOpts;
  addLigneDevis();
};

window.addLigneDevis = () => {
  const container = document.getElementById('devis-lignes');
  const div = document.createElement('div');
  div.className = 'devis-ligne';
  div.style.cssText = 'display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:.5rem;margin-bottom:.5rem;align-items:end';
  div.innerHTML = `
    <div><label class="form-label" style="font-size:.75rem">Désignation</label><input class="form-control dv-designation" placeholder="Description du service" oninput="calcDevisTotal()"></div>
    <div><label class="form-label" style="font-size:.75rem">Qté</label><input class="form-control dv-qte" type="number" value="1" min="1" oninput="calcDevisTotal()"></div>
    <div><label class="form-label" style="font-size:.75rem">Prix U.</label><input class="form-control dv-prix" type="number" value="0" min="0" oninput="calcDevisTotal()"></div>
    <button class="btn btn-sm btn-danger" style="margin-top:1.5rem" onclick="this.closest('.devis-ligne').remove();calcDevisTotal()"><i class="fas fa-times"></i></button>
  `;
  container.appendChild(div);
};

window.calcDevisTotal = () => {
  let sousTotal = 0;
  document.querySelectorAll('.devis-ligne').forEach(l => {
    sousTotal += (+l.querySelector('.dv-qte').value || 0) * (+l.querySelector('.dv-prix').value || 0);
  });
  const remise = +document.getElementById('dv-remise')?.value || 0;
  const tva = +document.getElementById('dv-tva')?.value || 0;
  const apresRemise = sousTotal - (sousTotal * remise / 100);
  const total = apresRemise + (apresRemise * tva / 100);
  const el = document.getElementById('devis-total-display');
  if (el) el.textContent = `Total : ${formatMoney(total, App.params.devise)}`;
};

window.updateDevisStatut = async (id, statut) => {
  const labels = { envoye: 'marqué envoyé', accepte: 'accepté', refuse: 'refusé' };
  try {
    await api.put(`/devis/${id}/statut`, { statut });
    toast(`Devis ${labels[statut] || statut}`, 'success');
    navigateTo('devis');
  } catch (e) { toast(e.message, 'error'); }
};

window.convertDevisEnFacture = async (id, numero) => {
  if (!confirm(`Convertir le devis ${numero} en facture ?`)) return;
  try {
    const { message, data } = await api.post(`/devis/${id}/convertir`, {});
    toast(message || 'Facture créée', 'success');
    navigateTo('factures');
  } catch (e) { toast(e.message, 'error'); }
};

window.deleteDevis = async (id, numero) => {
  if (!confirm(`Supprimer le devis ${numero} ?`)) return;
  try { await api.delete(`/devis/${id}`); toast('Devis supprimé'); navigateTo('devis'); }
  catch (e) { toast(e.message, 'error'); }
};

// ============================================================
// DEPENSES
// ============================================================
async function renderDepenses(container) {
  let page = 1;

  async function load() {
    const { data, total, pages } = await api.get(`/depenses?page=${page}&limit=20`);

    container.innerHTML = `
      <div class="page-header">
        <h1>Dépenses <span style="font-size:.9rem;font-weight:400;color:var(--text-muted)">(${total})</span></h1>
        <button class="btn btn-primary" onclick="openDepenseModal()"><i class="fas fa-plus"></i> Nouvelle Dépense</button>
      </div>
      <div class="card">
        <div class="table-responsive">
          <table>
            <thead><tr><th>Date</th><th>Description</th><th>Catégorie</th><th>Montant</th><th>Mode</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.map(d => `
                <tr>
                  <td>${formatDate(d.date)}</td>
                  <td>${d.description}</td>
                  <td><span class="badge badge-secondary">${categorieLabels[d.categorie] || d.categorie}</span></td>
                  <td class="fw-bold text-danger">${formatMoney(d.montant, App.params.devise)}</td>
                  <td>${d.modePaiement}</td>
                  <td><div class="d-flex gap-2">
                    <button class="btn btn-sm btn-outline-primary" onclick="openDepenseModal('${d._id}')"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-danger" onclick="deleteDepense('${d._id}')"><i class="fas fa-trash"></i></button>
                  </div></td>
                </tr>`).join('') || '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-receipt"></i><p>Aucune dépense</p></div></td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-body d-flex justify-content-end"><div id="dep-pagination" class="pagination"></div></div>
      </div>`;

    renderPagination('dep-pagination', page, pages, p => { page = p; load(); });
  }
  await load();
}

window.openDepenseModal = async (id = null) => {
  let d = {};
  if (id) {
    const { data: depenses } = await api.get(`/depenses?limit=200`);
    d = depenses.find(x => x._id === id) || {};
  }
  const cats = ['achat_materiel','transport','internet','electricite','salaires','loyer','fournitures','autre'];
  const catOpts = cats.map(c => `<option value="${c}" ${d.categorie===c?'selected':''}>${categorieLabels[c]}</option>`).join('');

  openModal('Dépense', `
    ${id ? '' : serviceFieldHTML('d-service')}
    <div class="form-group"><label class="form-label">Description *</label><input class="form-control" id="d-desc" value="${d.description||''}"></div>
    <div class="form-group"><label class="form-label">Catégorie *</label><select class="form-select" id="d-cat"><option value="">-- Choisir --</option>${catOpts}</select></div>
    <div class="form-group"><label class="form-label">Montant *</label><input class="form-control" id="d-montant" type="number" value="${d.montant||''}"></div>
    <div class="form-group"><label class="form-label">Date *</label><input class="form-control" id="d-date" type="date" value="${d.date ? d.date.slice(0,10) : new Date().toISOString().slice(0,10)}"></div>
    <div class="form-group"><label class="form-label">Mode de paiement</label>
      <select class="form-select" id="d-mode">
        <option value="especes" ${d.modePaiement==='especes'?'selected':''}>Espèces</option>
        <option value="virement" ${d.modePaiement==='virement'?'selected':''}>Virement</option>
        <option value="mobile_money" ${d.modePaiement==='mobile_money'?'selected':''}>Mobile Money</option>
      </select>
    </div>
  `, async () => {
    const body = { description: document.getElementById('d-desc').value, categorie: document.getElementById('d-cat').value, montant: +document.getElementById('d-montant').value, date: document.getElementById('d-date').value, modePaiement: document.getElementById('d-mode').value };
    if (!body.description || !body.categorie || !body.montant) { toast('Champs requis manquants', 'error'); return false; }
    if (!id && !fillService(body, 'd-service')) return false;
    if (id) await api.put(`/depenses/${id}`, body);
    else await api.post('/depenses', body);
    toast(id ? 'Dépense modifiée' : 'Dépense créée', 'success');
    navigateTo('depenses');
  });
};

window.deleteDepense = async (id) => {
  if (!confirm('Supprimer cette dépense ?')) return;
  try { await api.delete(`/depenses/${id}`); toast('Dépense supprimée'); navigateTo('depenses'); }
  catch (e) { toast(e.message, 'error'); }
};

// ============================================================
// RECETTES
// ============================================================
async function renderRecettes(container) {
  let page = 1;
  const useApprenant = moduleCentreCourant('apprenants') && !moduleCentreCourant('clients');
  const colTiers = useApprenant ? 'Apprenant' : 'Client';

  async function load() {
    const { data, total, pages } = await api.get(`/recettes?page=${page}&limit=20`);

    container.innerHTML = `
      <div class="page-header">
        <h1>Recettes <span style="font-size:.9rem;font-weight:400;color:var(--text-muted)">(${total})</span></h1>
        <button class="btn btn-primary" onclick="openRecetteModal()"><i class="fas fa-plus"></i> Enregistrer Recette</button>
      </div>
      <div class="card">
        <div class="table-responsive">
          <table>
            <thead><tr><th>Date</th><th>Description</th><th>${colTiers}</th><th>Montant</th><th>Mode</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.map(r => `
                <tr>
                  <td>${formatDate(r.date)}</td>
                  <td>${r.description}</td>
                  <td>${r.apprenant?.nom || r.client?.nom || '-'}</td>
                  <td class="fw-bold text-success">${formatMoney(r.montant, App.params.devise)}</td>
                  <td>${r.modePaiement}</td>
                  <td><button class="btn btn-sm btn-danger" onclick="deleteRecette('${r._id}')"><i class="fas fa-trash"></i></button></td>
                </tr>`).join('') || '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-coins"></i><p>Aucune recette</p></div></td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-body d-flex justify-content-end"><div id="rec-pagination" class="pagination"></div></div>
      </div>`;
    renderPagination('rec-pagination', page, pages, p => { page = p; load(); });
  }
  await load();
}

window.openRecetteModal = async () => {
  const useApprenant = moduleCentreCourant('apprenants') && !moduleCentreCourant('clients');
  let tiersHTML = '';
  if (useApprenant) {
    const { data: apprenants } = await api.get('/formation/apprenants?limit=500');
    const opts = apprenants.map(a => `<option value="${a._id}">${a.nom}${a.matiere ? ' — ' + a.matiere.nom : ''}</option>`).join('');
    tiersHTML = `<div class="form-group"><label class="form-label">Apprenant</label><select class="form-select" id="r-apprenant"><option value="">-- Optionnel --</option>${opts}</select></div>`;
  } else {
    const { data: clients } = await api.get('/clients');
    const opts = clients.map(c => `<option value="${c._id}">${c.nom}</option>`).join('');
    tiersHTML = `<div class="form-group"><label class="form-label">Client</label><select class="form-select" id="r-client"><option value="">-- Optionnel --</option>${opts}</select></div>`;
  }

  openModal('Enregistrer une Recette', `
    ${serviceFieldHTML('r-service')}
    <div class="form-group"><label class="form-label">Description *</label><input class="form-control" id="r-desc"></div>
    ${tiersHTML}
    <div class="form-group"><label class="form-label">Montant *</label><input class="form-control" id="r-montant" type="number"></div>
    <div class="form-group"><label class="form-label">Date *</label><input class="form-control" id="r-date" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
    <div class="form-group"><label class="form-label">Mode de paiement</label>
      <select class="form-select" id="r-mode">
        <option value="especes">Espèces</option>
        <option value="virement">Virement</option>
        <option value="mobile_money">Mobile Money</option>
      </select>
    </div>
  `, async () => {
    const body = {
      description: document.getElementById('r-desc').value,
      client: document.getElementById('r-client')?.value || null,
      apprenant: document.getElementById('r-apprenant')?.value || null,
      montant: +document.getElementById('r-montant').value,
      date: document.getElementById('r-date').value,
      modePaiement: document.getElementById('r-mode').value,
    };
    if (!body.description || !body.montant) { toast('Champs requis manquants', 'error'); return false; }
    if (!fillService(body, 'r-service')) return false;
    await api.post('/recettes', body);
    toast('Recette enregistrée', 'success');
    navigateTo('recettes');
  });
};

window.deleteRecette = async (id) => {
  if (!confirm('Supprimer cette recette ?')) return;
  try { await api.delete(`/recettes/${id}`); toast('Recette supprimée'); navigateTo('recettes'); }
  catch (e) { toast(e.message, 'error'); }
};

// ============================================================
// EMPLOYES
// ============================================================
async function renderEmployes(container) {
  const { data } = await api.get('/employes');
  const isAdmin = App.user.role === 'admin';

  container.innerHTML = `
    <div class="page-header">
      <h1>Employés</h1>
      ${isAdmin ? `<button class="btn btn-primary" onclick="openEmployeModal()"><i class="fas fa-plus"></i> Nouvel Employé</button>` : ''}
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:1rem">
      ${data.map(e => `
        <div class="card">
          <div class="card-body">
            <div class="d-flex align-items-center gap-3 mb-3">
              <div class="avatar" style="width:48px;height:48px;font-size:1.1rem">${e.nom.charAt(0)}</div>
              <div>
                <div class="fw-bold">${e.nom}</div>
                <div class="text-muted" style="font-size:.85rem">${e.fonction}</div>
              </div>
              ${isAdmin ? `<div class="ms-auto d-flex gap-2">
                <button class="btn btn-sm btn-outline-primary" onclick="openEmployeModal('${e._id}')"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteEmploye('${e._id}','${e.nom}')"><i class="fas fa-trash"></i></button>
              </div>` : ''}
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;font-size:.85rem">
              <div><i class="fas fa-phone text-muted"></i> ${e.telephone}</div>
              <div><i class="fas fa-coins text-muted"></i> ${formatMoney(e.salaire, App.params.devise)}</div>
              <div><i class="fas fa-calendar text-muted"></i> ${formatDate(e.dateEmbauche)}</div>
              ${e.email ? `<div><i class="fas fa-envelope text-muted"></i> ${e.email}</div>` : ''}
            </div>
          </div>
        </div>`).join('') || '<div class="empty-state"><i class="fas fa-user-tie"></i><p>Aucun employé</p></div>'}
    </div>`;
}

window.openEmployeModal = async (id = null) => {
  let e = {};
  if (id) { const { data } = await api.get('/employes'); e = data.find(x => x._id === id) || {}; }
  openModal('Employé', `
    ${id ? '' : serviceFieldHTML('e-service')}
    <div class="form-group"><label class="form-label">Nom *</label><input class="form-control" id="e-nom" value="${e.nom||''}"></div>
    <div class="form-group"><label class="form-label">Fonction *</label><input class="form-control" id="e-fonction" value="${e.fonction||''}"></div>
    <div class="form-group"><label class="form-label">Téléphone *</label><input class="form-control" id="e-tel" value="${e.telephone||''}"></div>
    <div class="form-group"><label class="form-label">Email</label><input class="form-control" id="e-email" type="email" value="${e.email||''}"></div>
    <div class="form-group"><label class="form-label">Salaire *</label><input class="form-control" id="e-salaire" type="number" value="${e.salaire||''}"></div>
    <div class="form-group"><label class="form-label">Date d'embauche *</label><input class="form-control" id="e-date" type="date" value="${e.dateEmbauche ? e.dateEmbauche.slice(0,10) : ''}"></div>
    <div class="form-group"><label class="form-label">Adresse</label><input class="form-control" id="e-adresse" value="${e.adresse||''}"></div>
  `, async () => {
    const body = { nom: document.getElementById('e-nom').value, fonction: document.getElementById('e-fonction').value, telephone: document.getElementById('e-tel').value, email: document.getElementById('e-email').value, salaire: +document.getElementById('e-salaire').value, dateEmbauche: document.getElementById('e-date').value, adresse: document.getElementById('e-adresse').value };
    if (!body.nom || !body.fonction || !body.telephone || !body.salaire || !body.dateEmbauche) { toast('Champs requis manquants', 'error'); return false; }
    if (!id && !fillService(body, 'e-service')) return false;
    if (id) await api.put(`/employes/${id}`, body);
    else await api.post('/employes', body);
    toast(id ? 'Employé modifié' : 'Employé créé', 'success');
    navigateTo('employes');
  });
};

window.deleteEmploye = async (id, nom) => {
  if (!confirm(`Supprimer ${nom} ?`)) return;
  try { await api.delete(`/employes/${id}`); toast('Employé supprimé'); navigateTo('employes'); }
  catch (e) { toast(e.message, 'error'); }
};

// ============================================================
// STOCKS
// ============================================================
async function renderStocks(container) {
  const { data, alertes } = await api.get('/stocks');
  const isAdmin = App.user.role === 'admin';

  container.innerHTML = `
    <div class="page-header">
      <h1>Stocks ${alertes > 0 ? `<span class="badge badge-danger">${alertes} alerte${alertes > 1 ? 's' : ''}</span>` : ''}</h1>
      ${isAdmin ? `<button class="btn btn-primary" onclick="openStockModal()"><i class="fas fa-plus"></i> Nouveau Produit</button>` : ''}
    </div>
    <div class="card">
      <div class="table-responsive">
        <table>
          <thead><tr><th>Produit</th><th>Catégorie</th><th>Quantité</th><th>Seuil Alerte</th><th>Prix Vente</th><th>Actions</th></tr></thead>
          <tbody>
            ${data.map(s => `
              <tr class="${s.quantite <= s.seuilAlerte ? 'stock-low' : ''}">
                <td>
                  <strong>${s.nom}</strong>${s.reference ? ` <small class="text-muted">(${s.reference})</small>` : ''}
                  ${s.quantite <= s.seuilAlerte ? ' <span class="badge badge-danger">Stock bas</span>' : ''}
                </td>
                <td><span class="badge badge-secondary">${categorieLabels[s.categorie] || s.categorie}</span></td>
                <td class="fw-bold" style="color:${s.quantite <= s.seuilAlerte ? 'var(--danger)' : 'var(--success)'}">${s.quantite}</td>
                <td>${s.seuilAlerte}</td>
                <td>${s.prixVente ? formatMoney(s.prixVente, App.params.devise) : '-'}</td>
                <td><div class="d-flex gap-2">
                  <button class="btn btn-sm btn-success" onclick="mouvementStock('${s._id}','entree','${s.nom}')"><i class="fas fa-plus"></i></button>
                  <button class="btn btn-sm btn-warning" onclick="mouvementStock('${s._id}','sortie','${s.nom}')"><i class="fas fa-minus"></i></button>
                  ${isAdmin ? `<button class="btn btn-sm btn-outline-primary" onclick="openStockModal('${s._id}')"><i class="fas fa-edit"></i></button>
                  <button class="btn btn-sm btn-danger" onclick="deleteStock('${s._id}','${s.nom}')"><i class="fas fa-trash"></i></button>` : ''}
                </div></td>
              </tr>`).join('') || '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-box-open"></i><p>Aucun produit</p></div></td></tr>'}
          </tbody>
        </table>
      </div>
    </div>`;
}

window.mouvementStock = (id, type, nom) => {
  openModal(`${type === 'entree' ? 'Entrée' : 'Sortie'} - ${nom}`, `
    <div class="form-group"><label class="form-label">Quantité *</label><input class="form-control" id="mv-qte" type="number" min="1" value="1"></div>
    <div class="form-group"><label class="form-label">Motif</label><input class="form-control" id="mv-motif"></div>
  `, async () => {
    const qte = +document.getElementById('mv-qte').value;
    if (!qte || qte < 1) { toast('Quantité invalide', 'error'); return false; }
    await api.post(`/stocks/${id}/mouvement`, { type, quantite: qte, motif: document.getElementById('mv-motif').value });
    toast(`${type === 'entree' ? 'Entrée' : 'Sortie'} enregistrée`, 'success');
    navigateTo('stocks');
  });
};

window.openStockModal = async (id = null) => {
  let s = {};
  if (id) { const { data } = await api.get('/stocks'); s = data.find(x => x._id === id) || {}; }
  const cats = ['ordinateurs','claviers','souris','disques_durs','imprimantes','cables_reseau','autre'];
  const catOpts = cats.map(c => `<option value="${c}" ${s.categorie===c?'selected':''}>${categorieLabels[c]}</option>`).join('');

  openModal('Produit', `
    ${id ? '' : serviceFieldHTML('s-service')}
    <div class="form-group"><label class="form-label">Nom *</label><input class="form-control" id="s-nom" value="${s.nom||''}"></div>
    <div class="form-group"><label class="form-label">Catégorie *</label><select class="form-select" id="s-cat"><option value="">-- Choisir --</option>${catOpts}</select></div>
    <div class="form-group"><label class="form-label">Référence</label><input class="form-control" id="s-ref" value="${s.reference||''}"></div>
    <div class="form-group"><label class="form-label">Quantité initiale</label><input class="form-control" id="s-qte" type="number" value="${s.quantite||0}"></div>
    <div class="form-group"><label class="form-label">Seuil d'alerte</label><input class="form-control" id="s-seuil" type="number" value="${s.seuilAlerte||5}"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Prix Achat</label><input class="form-control" id="s-pachat" type="number" value="${s.prixAchat||''}"></div>
      <div class="form-group"><label class="form-label">Prix Vente</label><input class="form-control" id="s-pvente" type="number" value="${s.prixVente||''}"></div>
    </div>
    <div class="form-group"><label class="form-label">Fournisseur</label><input class="form-control" id="s-fourn" value="${s.fournisseur||''}"></div>
  `, async () => {
    const body = { nom: document.getElementById('s-nom').value, categorie: document.getElementById('s-cat').value, reference: document.getElementById('s-ref').value, quantite: +document.getElementById('s-qte').value, seuilAlerte: +document.getElementById('s-seuil').value, prixAchat: +document.getElementById('s-pachat').value||undefined, prixVente: +document.getElementById('s-pvente').value||undefined, fournisseur: document.getElementById('s-fourn').value };
    if (!body.nom || !body.categorie) { toast('Champs requis manquants', 'error'); return false; }
    if (!id && !fillService(body, 's-service')) return false;
    if (id) await api.put(`/stocks/${id}`, body);
    else await api.post('/stocks', body);
    toast(id ? 'Produit modifié' : 'Produit créé', 'success');
    navigateTo('stocks');
  });
};

window.deleteStock = async (id, nom) => {
  if (!confirm(`Supprimer "${nom}" ?`)) return;
  try { await api.delete(`/stocks/${id}`); toast('Produit supprimé'); navigateTo('stocks'); }
  catch (e) { toast(e.message, 'error'); }
};

// ============================================================
// RAPPORTS
// ============================================================
async function renderRapports(container) {
  let type = 'mois';

  async function load() {
    const { data } = await api.get(`/rapports?type=${type}`);
    const d = App.params.devise || 'FCFA';

    container.innerHTML = `
      <div class="page-header">
        <h1>Rapports & Statistiques</h1>
        <div class="d-flex gap-2">
          <a href="${API_BASE.replace('/api','')}/api/rapports/pdf?type=${type}${App.currentService ? '&service=' + App.currentService : ''}" target="_blank" class="btn btn-danger"><i class="fas fa-file-pdf"></i> PDF</a>
          <a href="${API_BASE.replace('/api','')}/api/rapports/excel?type=${type}${App.currentService ? '&service=' + App.currentService : ''}" class="btn btn-success"><i class="fas fa-file-excel"></i> Excel</a>
        </div>
      </div>
      <div class="d-flex gap-2 mb-3 flex-wrap">
        ${['jour','semaine','mois','annee'].map(t => `<button class="btn ${type===t?'btn-primary':'btn-outline-primary'}" onclick="window._changeRapportType('${t}')">${t.charAt(0).toUpperCase()+t.slice(1)}</button>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem;margin-bottom:1.5rem">
        ${statCard('fa-arrow-up','Total Recettes',formatMoney(data.totalRecettes,d),'','#28a745','rgba(40,167,69,.12)')}
        ${statCard('fa-arrow-down','Total Dépenses',formatMoney(data.totalDepenses,d),'','#dc3545','rgba(220,53,69,.12)')}
        ${statCard('fa-chart-line','Bénéfice Net',formatMoney(data.benefice,d),'',data.benefice>=0?'#28a745':'#dc3545',data.benefice>=0?'rgba(40,167,69,.12)':'rgba(220,53,69,.12)')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
        <div class="card">
          <div class="card-header">Recettes par mode de paiement</div>
          <div class="card-body"><div class="chart-container"><canvas id="chart-recettes"></canvas></div></div>
        </div>
        <div class="card">
          <div class="card-header">Dépenses par catégorie</div>
          <div class="card-body"><div class="chart-container"><canvas id="chart-depenses"></canvas></div></div>
        </div>
      </div>`;

    window._changeRapportType = (t) => { type = t; load(); };

    if (data.recettesParMode.length) {
      new Chart(document.getElementById('chart-recettes'), {
        type: 'doughnut',
        data: { labels: data.recettesParMode.map(r => r._id), datasets: [{ data: data.recettesParMode.map(r => r.total), backgroundColor: ['#0d6efd','#28a745','#ffc107','#17a2b8'] }] },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }
    if (data.depensesParCategorie.length) {
      new Chart(document.getElementById('chart-depenses'), {
        type: 'doughnut',
        data: { labels: data.depensesParCategorie.map(d => categorieLabels[d._id]||d._id), datasets: [{ data: data.depensesParCategorie.map(d => d.total), backgroundColor: ['#dc3545','#fd7e14','#6f42c1','#20c997','#e83e8c','#6c757d'] }] },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }
  }
  await load();
}

// ============================================================
// JOURNAL
// ============================================================
async function renderJournal(container) {
  const { data } = await api.get('/journal');
  container.innerHTML = `
    <div class="page-header"><h1>Journal d'Activité</h1></div>
    <div class="card">
      <div class="table-responsive">
        <table>
          <thead><tr><th>Date/Heure</th><th>Utilisateur</th><th>Module</th><th>Action</th></tr></thead>
          <tbody>
            ${data.map(j => `
              <tr>
                <td style="white-space:nowrap">${formatDateTime(j.createdAt)}</td>
                <td>${j.utilisateur?.nom || '-'}</td>
                <td><span class="badge badge-primary">${j.module}</span></td>
                <td>${j.action}</td>
              </tr>`).join('') || '<tr><td colspan="4"><div class="empty-state"><i class="fas fa-clipboard-list"></i><p>Journal vide</p></div></td></tr>'}
          </tbody>
        </table>
      </div>
    </div>`;
}

// ============================================================
// PARAMETRES
// ============================================================
async function renderParametres(container) {
  const { data: p } = await api.get('/parametres');

  const isAdmin = App.user.role === 'admin';
  container.innerHTML = `
    <div class="page-header"><h1>Paramètres</h1></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;max-width:900px">
      ${isAdmin ? `
      <div class="card">
        <div class="card-header"><i class="fas fa-building"></i> Informations Générales (global)</div>
        <div class="card-body">
          <form id="form-params">
            <div class="form-group"><label class="form-label">Nom de l'entreprise</label><input class="form-control" id="param-nom" value="${p.nomEntreprise||''}"></div>
            <div class="form-group"><label class="form-label">Téléphone</label><input class="form-control" id="param-tel" value="${p.telephone||''}"></div>
            <div class="form-group"><label class="form-label">Email</label><input class="form-control" id="param-email" value="${p.email||''}"></div>
            <div class="form-group"><label class="form-label">Adresse</label><textarea class="form-control" id="param-adresse" rows="2">${p.adresse||''}</textarea></div>
            <div class="form-group"><label class="form-label">Site Web</label><input class="form-control" id="param-site" value="${p.siteWeb||''}"></div>
            <div class="form-group"><label class="form-label">Devise</label><input class="form-control" id="param-devise" value="${p.devise||'FCFA'}"></div>
            <div class="form-group"><label class="form-label">Taux TVA (%)</label><input class="form-control" id="param-tva" type="number" value="${p.tauxTVA||0}"></div>
            <div class="form-group"><label class="form-label">Pied de page facture</label><textarea class="form-control" id="param-piedpage" rows="2">${p.piedPage||''}</textarea></div>
            <button class="btn btn-primary w-100" type="submit"><i class="fas fa-save"></i> Enregistrer</button>
          </form>
        </div>
      </div>` : ''}
      <div class="card">
        <div class="card-header"><i class="fas fa-palette"></i> Interface & Apparence</div>
        <div class="card-body">
          <div class="form-group"><label class="form-label">Couleur principale</label>
            <input type="color" class="form-control" id="param-couleur" value="${p.couleurPrimaire||'#0d6efd'}" style="height:50px">
          </div>
          <div class="form-group mt-3"><label class="form-label">Thème de l'interface</label>
            <div class="d-flex gap-3 mt-2">
              <label class="toggle-switch">
                <input type="checkbox" id="theme-mode" ${localStorage.getItem('kmk_theme')==='dark' ? 'checked' : ''} onchange="applyTheme(this.checked?'dark':'light')">
                <span class="toggle-slider"></span>
                <span>Mode sombre</span>
              </label>
            </div>
          </div>
          <hr>
          <div class="card" style="padding:1rem;background:var(--body-bg)">
            <h6><i class="fas fa-key"></i> Changer le mot de passe</h6>
            <form id="form-pwd" style="margin-top:.75rem">
              <div class="form-group"><label class="form-label">Ancien mot de passe</label><input class="form-control" id="pwd-old" type="password"></div>
              <div class="form-group"><label class="form-label">Nouveau mot de passe</label><input class="form-control" id="pwd-new" type="password"></div>
              <button class="btn btn-outline-primary w-100" type="submit"><i class="fas fa-lock"></i> Modifier</button>
            </form>
          </div>
        </div>
      </div>
    </div>`;

  document.getElementById('form-params')?.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const body = {
        nomEntreprise: document.getElementById('param-nom').value,
        telephone: document.getElementById('param-tel').value,
        email: document.getElementById('param-email').value,
        adresse: document.getElementById('param-adresse').value,
        siteWeb: document.getElementById('param-site').value,
        devise: document.getElementById('param-devise').value,
        tauxTVA: +document.getElementById('param-tva').value,
        piedPage: document.getElementById('param-piedpage').value,
        couleurPrimaire: document.getElementById('param-couleur').value,
      };
      await api.put('/parametres', body);
      await loadParams();
      toast('Paramètres enregistrés', 'success');
    } catch (err) { toast(err.message, 'error'); }
  });

  document.getElementById('form-pwd').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await api.put('/auth/updatepassword', { ancienPassword: document.getElementById('pwd-old').value, nouveauPassword: document.getElementById('pwd-new').value });
      toast('Mot de passe modifié', 'success');
      e.target.reset();
    } catch (err) { toast(err.message, 'error'); }
  });
}

// ============================================================
// CENTRES (Admin only)
// ============================================================
async function renderServices(container) {
  const { data } = await api.get('/services');
  App.services = data;

  container.innerHTML = `
    <div class="page-header">
      <h1>Centres d'activité</h1>
      <button class="btn btn-primary" onclick="openServiceModal()"><i class="fas fa-plus"></i> Nouveau Centre</button>
    </div>
    <div class="card">
      <div class="table-responsive"><table>
        <thead><tr><th>Nom</th><th>Préfixe</th><th>Modules actifs</th><th>Statut</th><th>Actions</th></tr></thead>
        <tbody>
          ${data.map(s => `
            <tr style="${s.actif === false ? 'opacity:.5' : ''}">
              <td><strong>${s.nom}</strong>${s.nomEntreprise && s.nomEntreprise !== s.nom ? `<br><small class="text-muted">${s.nomEntreprise}</small>` : ''}</td>
              <td><span class="badge badge-primary">${s.prefixe}</span></td>
              <td style="font-size:.8rem">${(s.modules || []).map(m => moduleLabels[m] || m).join(', ')}</td>
              <td><span class="badge ${s.actif === false ? 'badge-danger' : 'badge-success'}">${s.actif === false ? 'Désactivé' : 'Actif'}</span></td>
              <td><div class="d-flex gap-2">
                <button class="btn btn-sm btn-outline-primary" onclick="openServiceModal('${s._id}')"><i class="fas fa-edit"></i></button>
                ${s.prefixe !== 'KMK' && s.actif !== false ? `<button class="btn btn-sm btn-danger" onclick="disableService('${s._id}','${s.nom}')"><i class="fas fa-ban"></i></button>` : ''}
              </div></td>
            </tr>`).join('')}
        </tbody>
      </table></div>
    </div>`;
}

window.openServiceModal = async (id = null) => {
  const s = id ? (App.services.find(x => x._id === id) || {}) : {};
  const actifsMods = s.modules || ['dashboard', 'recettes', 'depenses', 'clients', 'factures', 'rapports'];
  const modCheckboxes = ALL_MODULES.map(m => `
    <label style="display:inline-flex;align-items:center;gap:.35rem;margin:.2rem .6rem .2rem 0;font-size:.85rem">
      <input type="checkbox" class="sv-module" value="${m}" ${actifsMods.includes(m) ? 'checked' : ''}
        ${m === 'dashboard' ? 'checked disabled' : ''}> ${moduleLabels[m]}
    </label>`).join('');

  openModal(id ? 'Modifier le centre' : 'Nouveau centre', `
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Nom du centre *</label><input class="form-control" id="sv-nom" value="${s.nom || ''}"></div>
      <div class="form-group"><label class="form-label">Préfixe * (numéros)</label><input class="form-control" id="sv-prefixe" maxlength="6" value="${s.prefixe || ''}" ${s.prefixe === 'KMK' ? 'readonly' : ''} placeholder="ex: FORM"></div>
    </div>
    <div class="form-group"><label class="form-label">Modules activés</label><div style="padding:.5rem;border:1px solid var(--border);border-radius:8px">${modCheckboxes}</div></div>
    <hr>
    <p style="font-size:.85rem;color:var(--text-muted)">Entête des documents PDF de ce centre (laisser vide pour utiliser les valeurs globales) :</p>
    <div class="form-group"><label class="form-label">Nom sur les factures</label><input class="form-control" id="sv-entreprise" value="${s.nomEntreprise || ''}"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Téléphone</label><input class="form-control" id="sv-tel" value="${s.telephone || ''}"></div>
      <div class="form-group"><label class="form-label">Email</label><input class="form-control" id="sv-email" value="${s.email || ''}"></div>
    </div>
    <div class="form-group"><label class="form-label">Adresse</label><input class="form-control" id="sv-adresse" value="${s.adresse || ''}"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Couleur principale</label><input type="color" class="form-control" id="sv-couleur" value="${s.couleurPrimaire || '#0d6efd'}" style="height:44px"></div>
      <div class="form-group"><label class="form-label">Pied de page</label><input class="form-control" id="sv-pied" value="${s.piedPage || ''}"></div>
    </div>
  `, async () => {
    const modules = [...document.querySelectorAll('.sv-module')].filter(c => c.checked).map(c => c.value);
    if (!modules.includes('dashboard')) modules.push('dashboard');
    const body = {
      nom: document.getElementById('sv-nom').value.trim(),
      prefixe: document.getElementById('sv-prefixe').value.trim().toUpperCase(),
      modules,
      nomEntreprise: document.getElementById('sv-entreprise').value.trim(),
      telephone: document.getElementById('sv-tel').value.trim(),
      email: document.getElementById('sv-email').value.trim(),
      adresse: document.getElementById('sv-adresse').value.trim(),
      couleurPrimaire: document.getElementById('sv-couleur').value,
      piedPage: document.getElementById('sv-pied').value.trim(),
    };
    if (!body.nom || !body.prefixe) { toast('Nom et préfixe requis', 'error'); return false; }
    if (id) await api.put(`/services/${id}`, body);
    else await api.post('/services', body);
    toast(id ? 'Centre modifié' : 'Centre créé', 'success');
    const { data } = await api.get('/services');
    App.services = data;
    renderSidebar();
    navigateTo('services');
  });
};

window.disableService = async (id, nom) => {
  if (!confirm(`Désactiver le centre "${nom}" ? Ses données restent conservées mais il ne sera plus sélectionnable.`)) return;
  try {
    await api.delete(`/services/${id}`);
    toast('Centre désactivé');
    const { data } = await api.get('/services');
    App.services = data; renderSidebar();
    navigateTo('services');
  } catch (e) { toast(e.message, 'error'); }
};

// ============================================================
// USERS (Admin only)
// ============================================================
async function renderUsers(container) {
  const { data } = await api.get('/users');
  try { App.services = (await api.get('/services')).data; } catch { App.services = App.services || []; }
  const svcOpt = (sel) => `<option value="">Tous les centres (admin)</option>` +
    App.services.map(s => `<option value="${s._id}" ${sel === s._id ? 'selected' : ''}>${s.nom}</option>`).join('');

  container.innerHTML = `
    <div class="page-header">
      <h1>Gestion des Utilisateurs</h1>
      <button class="btn btn-primary" onclick="openUserModal()"><i class="fas fa-user-plus"></i> Nouvel utilisateur</button>
    </div>
    <div class="card">
      <div class="table-responsive">
        <table>
          <thead><tr><th>Nom</th><th>Email</th><th>Rôle</th><th>Centre</th><th>Statut</th><th>Actions</th></tr></thead>
          <tbody>
            ${data.map(u => `
              <tr>
                <td><div class="d-flex align-items-center gap-2"><div class="avatar" style="width:32px;height:32px;font-size:.75rem">${u.nom.charAt(0)}</div>${u.nom}</div></td>
                <td>${u.email}</td>
                <td>${statusBadge(u.role)}</td>
                <td>
                  <select class="form-select" style="width:190px;padding:.3rem .6rem;font-size:.8rem" onchange="changeUserService('${u._id}',this.value)">
                    ${svcOpt(u.serviceId || (u.service && u.service._id) || '')}
                  </select>
                </td>
                <td><span class="badge ${u.actif ? 'badge-success' : 'badge-danger'}">${u.actif ? 'Actif' : 'Désactivé'}</span></td>
                <td><div class="d-flex gap-2">
                  <button class="btn btn-sm btn-outline-primary" onclick="toggleUser('${u._id}')">${u.actif ? 'Désactiver' : 'Activer'}</button>
                  <select class="form-select" style="width:120px;padding:.3rem .6rem;font-size:.8rem" onchange="changeRole('${u._id}',this.value)">
                    <option value="employe" ${u.role==='employe'?'selected':''}>Employé</option>
                    <option value="admin" ${u.role==='admin'?'selected':''}>Admin</option>
                  </select>
                </div></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
    <p style="font-size:.8rem;color:var(--text-muted);margin-top:.75rem">
      <i class="fas fa-info-circle"></i> Un gérant rattaché à un centre ne voit que les données de ce centre.
      Laisser « Tous les centres » pour un administrateur global.
    </p>`;
}

window.openUserModal = () => {
  const svcOpts = App.services.map(s => `<option value="${s._id}">${s.nom}</option>`).join('');
  openModal('Nouvel utilisateur', `
    <div class="form-group"><label class="form-label">Nom complet *</label><input class="form-control" id="u-nom"></div>
    <div class="form-group"><label class="form-label">Email *</label><input class="form-control" id="u-email" type="email"></div>
    <div class="form-group"><label class="form-label">Mot de passe provisoire *</label><input class="form-control" id="u-pwd" type="text" value="Kmk@2026"></div>
    <div class="form-group"><label class="form-label">Téléphone</label><input class="form-control" id="u-tel"></div>
    <div class="form-group"><label class="form-label">Rôle *</label>
      <select class="form-select" id="u-role">
        <option value="employe">Gérant / Employé (cloisonné à un centre)</option>
        <option value="admin">Administrateur global</option>
      </select>
    </div>
    <div class="form-group"><label class="form-label">Centre</label>
      <select class="form-select" id="u-service"><option value="">— Aucun (admin global) —</option>${svcOpts}</select>
    </div>
  `, async () => {
    const body = {
      nom: document.getElementById('u-nom').value.trim(),
      email: document.getElementById('u-email').value.trim(),
      password: document.getElementById('u-pwd').value,
      telephone: document.getElementById('u-tel').value.trim(),
      role: document.getElementById('u-role').value,
      serviceId: document.getElementById('u-service').value || null,
    };
    if (!body.nom || !body.email || !body.password || body.password.length < 6) {
      toast('Nom, email et mot de passe (6+ caractères) requis', 'error'); return false;
    }
    await api.post('/auth/register', body);
    toast('Utilisateur créé', 'success');
    navigateTo('users');
  });
};

window.toggleUser = async (id) => {
  try { await api.put(`/users/${id}/toggle`); toast('Statut modifié'); navigateTo('users'); }
  catch (e) { toast(e.message, 'error'); }
};
window.changeRole = async (id, role) => {
  try { await api.put(`/users/${id}/role`, { role }); toast('Rôle modifié'); }
  catch (e) { toast(e.message, 'error'); }
};
window.changeUserService = async (id, serviceId) => {
  try { await api.put(`/users/${id}/service`, { serviceId: serviceId || null }); toast('Centre du compte modifié'); }
  catch (e) { toast(e.message, 'error'); navigateTo('users'); }
};

// ============================================================
// FORMATION — Apprenants
// ============================================================
const _resumeCreneaux = (creneaux = []) =>
  [...creneaux].sort((a, b) => a.jour - b.jour || a.heureDebut.localeCompare(b.heureDebut))
    .map(c => `${JOURS_COURT[c.jour]} ${c.heureDebut}–${c.heureFin}`).join(' · ') || '—';

async function renderApprenants(container) {
  let page = 1, matiere = '', statut = '', search = '';
  const { data: matieres } = await api.get('/formation/matieres');

  async function load() {
    const qs = `?page=${page}&limit=15${matiere ? '&matiere=' + matiere : ''}${statut ? '&statut=' + statut : ''}${search ? '&search=' + encodeURIComponent(search) : ''}`;
    const { data, total, pages } = await api.get('/formation/apprenants' + qs);

    container.innerHTML = `
      <div class="page-header">
        <h1>Apprenants <span style="font-size:.9rem;font-weight:400;color:var(--text-muted)">(${total})</span></h1>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-primary" onclick="openMatieresModal()"><i class="fas fa-layer-group"></i> Matières</button>
          <button class="btn btn-primary" onclick="openApprenantModal()"><i class="fas fa-plus"></i> Nouvel apprenant</button>
        </div>
      </div>
      <div class="card">
        <div class="card-header" style="display:flex;gap:.75rem;flex-wrap:wrap;align-items:center">
          <select class="form-select" style="width:180px" id="ap-f-matiere">
            <option value="">Toutes les matières</option>
            ${matieres.map(m => `<option value="${m._id}" ${matiere === m._id ? 'selected' : ''}>${m.nom}</option>`).join('')}
          </select>
          <select class="form-select" style="width:150px" id="ap-f-statut">
            <option value="">Tous les statuts</option>
            ${Object.entries(statutApprenantLabels).map(([v, [, l]]) => `<option value="${v}" ${statut === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
          <div class="search-box"><i class="fas fa-search"></i><input id="ap-f-search" class="form-control" placeholder="Rechercher..." value="${search}"></div>
        </div>
        <div class="table-responsive">
          <table>
            <thead><tr><th>Nom</th><th>Matière</th><th>Statut</th><th>Créneaux</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.length ? data.map(a => `
                <tr>
                  <td><strong>${a.nom}</strong>${a.telephone ? `<br><small class="text-muted">${a.telephone}</small>` : ''}</td>
                  <td>${a.matiere ? `<span class="badge" style="background:${a.matiere.couleur};color:#fff">${a.matiere.nom}</span>` : '<span class="text-muted">—</span>'}</td>
                  <td>${badgeStatutApprenant(a.statut)}</td>
                  <td style="font-size:.82rem">${_resumeCreneaux(a.creneaux)}</td>
                  <td><div class="d-flex gap-2">
                    <button class="btn btn-sm btn-outline-primary" onclick="openApprenantModal('${a._id}')"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-danger" onclick="deleteApprenant('${a._id}','${a.nom.replace(/'/g, "\\'")}')"><i class="fas fa-trash"></i></button>
                  </div></td>
                </tr>`).join('') : '<tr><td colspan="5"><div class="empty-state"><i class="fas fa-user-graduate"></i><p>Aucun apprenant</p></div></td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-body d-flex justify-content-end"><div id="ap-pagination" class="pagination"></div></div>
      </div>`;

    renderPagination('ap-pagination', page, pages, p => { page = p; load(); });
    document.getElementById('ap-f-matiere').addEventListener('change', e => { matiere = e.target.value; page = 1; load(); });
    document.getElementById('ap-f-statut').addEventListener('change', e => { statut = e.target.value; page = 1; load(); });
    document.getElementById('ap-f-search').addEventListener('input', debounce(e => { search = e.target.value; page = 1; load(); }));
  }
  await load();
}

function badgeStatutApprenant(s) {
  const [cls, label] = statutApprenantLabels[s] || ['secondary', s];
  return `<span class="badge badge-${cls}">${label}</span>`;
}

function creneauRowHTML(c = {}) {
  return `<div class="creneau-ligne" style="display:grid;grid-template-columns:1.3fr 1fr 1fr auto;gap:.5rem;margin-bottom:.5rem;align-items:end">
    <div><label class="form-label" style="font-size:.72rem">Jour</label>
      <select class="form-select cr-jour">${[1,2,3,4,5,6,7].map(j => `<option value="${j}" ${c.jour === j ? 'selected' : ''}>${JOURS[j]}</option>`).join('')}</select></div>
    <div><label class="form-label" style="font-size:.72rem">Début</label><input type="time" class="form-control cr-debut" value="${c.heureDebut || '08:00'}"></div>
    <div><label class="form-label" style="font-size:.72rem">Fin</label><input type="time" class="form-control cr-fin" value="${c.heureFin || '10:00'}"></div>
    <button class="btn btn-sm btn-danger" style="margin-bottom:.1rem" onclick="this.closest('.creneau-ligne').remove()"><i class="fas fa-times"></i></button>
  </div>`;
}
window.addCreneauRow = () => {
  document.getElementById('ap-creneaux').insertAdjacentHTML('beforeend', creneauRowHTML());
};

window.openApprenantModal = async (id = null) => {
  const { data: matieres } = await api.get('/formation/matieres');
  let a = { creneaux: [] };
  if (id) { const { data } = await api.get(`/formation/apprenants/${id}`); a = data; }

  const matOpts = `<option value="">— Aucune —</option>` +
    matieres.map(m => `<option value="${m._id}" ${a.matiereId === m._id ? 'selected' : ''}>${m.nom}</option>`).join('');
  const statutOpts = Object.entries(statutApprenantLabels)
    .map(([v, [, l]]) => `<option value="${v}" ${(a.statut || 'en_cours') === v ? 'selected' : ''}>${l}</option>`).join('');
  const niveauOpts = `<option value="">—</option>` +
    Object.entries(niveauLabels).map(([v, l]) => `<option value="${v}" ${a.niveau === v ? 'selected' : ''}>${l}</option>`).join('');
  const dISO = (d) => d ? new Date(d).toISOString().slice(0, 10) : '';

  openModal(id ? 'Modifier l\'apprenant' : 'Nouvel apprenant', `
    ${id ? '' : serviceFieldHTML('ap-service')}
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Nom *</label><input class="form-control" id="ap-nom" value="${a.nom || ''}"></div>
      <div class="form-group"><label class="form-label">Téléphone</label><input class="form-control" id="ap-tel" value="${a.telephone || ''}"></div>
    </div>
    <div class="form-group"><label class="form-label">Email</label><input class="form-control" id="ap-email" type="email" value="${a.email || ''}"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Logiciel / Matière</label><select class="form-select" id="ap-matiere">${matOpts}</select></div>
      <div class="form-group"><label class="form-label">Statut</label><select class="form-select" id="ap-statut">${statutOpts}</select></div>
      <div class="form-group"><label class="form-label">Niveau</label><select class="form-select" id="ap-niveau">${niveauOpts}</select></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
      <div class="form-group"><label class="form-label">Inscription</label><input class="form-control" id="ap-dins" type="date" value="${dISO(a.dateInscription) || new Date().toISOString().slice(0,10)}"></div>
      <div class="form-group"><label class="form-label">Fin prévue</label><input class="form-control" id="ap-dfin" type="date" value="${dISO(a.dateFinPrevue)}"></div>
    </div>
    <hr>
    <div class="d-flex justify-content-between align-items-center mb-2">
      <strong>Emploi du temps hebdomadaire</strong>
      <button class="btn btn-sm btn-outline-primary" onclick="addCreneauRow()"><i class="fas fa-plus"></i> Ajouter un créneau</button>
    </div>
    <div id="ap-creneaux">${(a.creneaux || []).map(creneauRowHTML).join('')}</div>
    <div class="form-group"><label class="form-label">Notes</label><textarea class="form-control" id="ap-notes" rows="2">${a.notes || ''}</textarea></div>
  `, async () => {
    const nom = document.getElementById('ap-nom').value.trim();
    if (!nom) { toast('Nom requis', 'error'); return false; }
    const horaires = [...document.querySelectorAll('.creneau-ligne')].map(el => ({
      jour: +el.querySelector('.cr-jour').value,
      heureDebut: el.querySelector('.cr-debut').value,
      heureFin: el.querySelector('.cr-fin').value,
    })).filter(h => h.heureDebut && h.heureFin);

    const body = {
      nom,
      telephone: document.getElementById('ap-tel').value.trim(),
      email: document.getElementById('ap-email').value.trim(),
      matiereId: document.getElementById('ap-matiere').value || null,
      statut: document.getElementById('ap-statut').value,
      niveau: document.getElementById('ap-niveau').value || null,
      dateInscription: document.getElementById('ap-dins').value || null,
      dateFinPrevue: document.getElementById('ap-dfin').value || null,
      notes: document.getElementById('ap-notes').value.trim(),
      horaires,
    };
    if (!id && !fillService(body, 'ap-service')) return false;
    if (id) await api.put(`/formation/apprenants/${id}`, body);
    else await api.post('/formation/apprenants', body);
    toast(id ? 'Apprenant modifié' : 'Apprenant créé', 'success');
    navigateTo('apprenants');
  }, 'lg');
};

window.deleteApprenant = async (id, nom) => {
  if (!confirm(`Retirer ${nom} de la liste ? (l'historique de présence est conservé)`)) return;
  try { await api.delete(`/formation/apprenants/${id}`); toast('Apprenant retiré'); navigateTo('apprenants'); }
  catch (e) { toast(e.message, 'error'); }
};

window.openMatieresModal = async () => {
  async function refresh() {
    const { data } = await api.get('/formation/matieres');
    document.getElementById('mat-list').innerHTML = data.map(m => `
      <div style="display:flex;gap:.5rem;align-items:center;margin-bottom:.4rem">
        <input type="color" value="${m.couleur}" style="width:38px;height:34px;padding:2px" onchange="updateMatiere('${m._id}',{couleur:this.value})">
        <input class="form-control" value="${m.nom}" onchange="updateMatiere('${m._id}',{nom:this.value})">
        <button class="btn btn-sm btn-danger" onclick="deleteMatiere('${m._id}','${m.nom.replace(/'/g, "\\'")}')"><i class="fas fa-trash"></i></button>
      </div>`).join('') || '<p class="text-muted">Aucune matière.</p>';
  }
  window.updateMatiere = async (id, patch) => {
    try { await api.put(`/formation/matieres/${id}`, patch); toast('Matière modifiée'); } catch (e) { toast(e.message, 'error'); }
  };
  window.deleteMatiere = async (id, nom) => {
    if (!confirm(`Supprimer la matière "${nom}" ?`)) return;
    try { await api.delete(`/formation/matieres/${id}`); toast('Matière supprimée'); refresh(); } catch (e) { toast(e.message, 'error'); }
  };
  window.addMatiere = async () => {
    const nom = document.getElementById('mat-new-nom').value.trim();
    const couleur = document.getElementById('mat-new-couleur').value;
    if (!nom) { toast('Nom requis', 'error'); return; }
    const body = { nom, couleur };
    if (!fillService(body, 'mat-service')) return;
    try {
      await api.post('/formation/matieres', body);
      document.getElementById('mat-new-nom').value = '';
      toast('Matière ajoutée'); refresh();
    } catch (e) { toast(e.message, 'error'); }
  };

  openModal('Matières (catégories de logiciel)', `
    ${serviceFieldHTML('mat-service')}
    <div id="mat-list" style="margin-bottom:1rem"></div>
    <hr>
    <div style="display:flex;gap:.5rem;align-items:center">
      <input type="color" id="mat-new-couleur" value="#6f42c1" style="width:38px;height:34px;padding:2px">
      <input class="form-control" id="mat-new-nom" placeholder="Nouvelle matière (ex: Photoshop)">
      <button class="btn btn-primary" onclick="addMatiere()"><i class="fas fa-plus"></i></button>
    </div>
  `, async () => { navigateTo('apprenants'); }, '');
  // pas de bouton "enregistrer" utile : tout est instantané
  document.querySelector('#modal-save-btn').textContent = 'Fermer';
  await refresh();
};

// ============================================================
// FORMATION — Emploi du temps
// ============================================================
async function renderPlanning(container) {
  let matiere = '';
  const { data: matieres } = await api.get('/formation/matieres');
  const JOURS_AFFICHES = [1, 2, 3, 4, 5, 6];

  async function load() {
    const { data } = await api.get('/formation/planning' + (matiere ? '?matiere=' + matiere : ''));
    const parJour = {};
    JOURS_AFFICHES.forEach(j => parJour[j] = []);
    data.forEach(c => { if (parJour[c.jour]) parJour[c.jour].push(c); });

    container.innerHTML = `
      <div class="page-header">
        <h1>Emploi du temps</h1>
        <select class="form-select" style="width:200px" id="pl-matiere">
          <option value="">Toutes les matières</option>
          ${matieres.map(m => `<option value="${m._id}" ${matiere === m._id ? 'selected' : ''}>${m.nom}</option>`).join('')}
        </select>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:1rem">
        ${JOURS_AFFICHES.map(j => `
          <div class="card">
            <div class="card-header" style="text-align:center">${JOURS[j]}</div>
            <div class="card-body" style="display:flex;flex-direction:column;gap:.5rem;min-height:60px">
              ${parJour[j].length ? parJour[j].map(c => `
                <div style="border-left:4px solid ${c.matiere ? c.matiere.couleur : '#999'};background:var(--body-bg);border-radius:6px;padding:.4rem .6rem">
                  <div style="font-weight:700;font-size:.85rem">${c.heureDebut}–${c.heureFin}</div>
                  <div style="font-size:.85rem">${c.apprenant.nom}</div>
                  <div style="font-size:.75rem;color:var(--text-muted)">${c.matiere ? c.matiere.nom : '—'}</div>
                </div>`).join('') : '<div style="color:var(--text-muted);font-size:.8rem;text-align:center">—</div>'}
            </div>
          </div>`).join('')}
      </div>`;
    document.getElementById('pl-matiere').addEventListener('change', e => { matiere = e.target.value; load(); });
  }
  await load();
}

// ============================================================
// FORMATION — Présences
// ============================================================
async function renderPresences(container) {
  let date = new Date().toISOString().slice(0, 10);
  const [{ data: apprenantsAll }, historique] = await Promise.all([
    api.get('/formation/apprenants?limit=500'),
    api.get('/formation/seances'),
  ]);

  async function load() {
    const { data } = await api.get(`/formation/feuille?date=${date}`);
    const radios = (apprenantId, courant) => Object.entries(presenceLabels).map(([v, [cls, l]]) =>
      `<label style="display:inline-flex;align-items:center;gap:.25rem;margin-right:.6rem;font-size:.82rem">
        <input type="radio" name="pr-${apprenantId}" value="${v}" ${courant === v ? 'checked' : ''}> ${l}
      </label>`).join('');

    container.innerHTML = `
      <div class="page-header">
        <h1>Feuille de présence</h1>
        <input type="date" class="form-control" style="width:180px" id="pr-date" value="${date}">
      </div>
      <div class="card">
        <div class="card-header d-flex justify-content-between align-items-center">
          <span>${JOURS[data.jour]} ${formatDate(date)}</span>
          <button class="btn btn-sm btn-outline-primary" onclick="addPresenceRow()"><i class="fas fa-plus"></i> Apprenant non prévu</button>
        </div>
        <div class="table-responsive">
          <table>
            <thead><tr><th>Apprenant</th><th>Matière</th><th>Horaire</th><th>Présence</th><th>Note</th></tr></thead>
            <tbody id="pr-tbody">
              ${data.attendus.length ? data.attendus.map(a => `
                <tr data-apprenant="${a.apprenant._id}" data-debut="${a.heureDebut || ''}" data-fin="${a.heureFin || ''}">
                  <td><strong>${a.apprenant.nom}</strong>${a.prevu ? '' : ' <span class="badge badge-secondary">ajouté</span>'}</td>
                  <td>${a.matiere ? `<span class="badge" style="background:${a.matiere.couleur};color:#fff">${a.matiere.nom}</span>` : '—'}</td>
                  <td>${a.heureDebut ? `${a.heureDebut}–${a.heureFin || ''}` : '—'}</td>
                  <td>${radios(a.apprenant._id, a.seance && a.seance.statutPresence)}</td>
                  <td><input class="form-control pr-note" style="min-width:140px" value="${a.seance && a.seance.note ? a.seance.note : ''}"></td>
                </tr>`).join('') : '<tr><td colspan="5"><div class="empty-state"><i class="fas fa-clipboard-check"></i><p>Personne de prévu ce jour</p></div></td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-body d-flex justify-content-end">
          <button class="btn btn-primary" onclick="savePresences()"><i class="fas fa-save"></i> Enregistrer la feuille</button>
        </div>
      </div>

      <div class="card" style="margin-top:1.5rem">
        <div class="card-header">Séances des 7 derniers jours</div>
        <div class="table-responsive">
          <table>
            <thead><tr><th>Date</th><th>Apprenant</th><th>Horaire</th><th>Présence</th></tr></thead>
            <tbody>
              ${(historique.data || []).map(s => `
                <tr>
                  <td>${formatDate(s.date)}</td>
                  <td>${s.apprenant ? s.apprenant.nom : '—'}</td>
                  <td>${s.heureDebut || ''}${s.heureFin ? '–' + s.heureFin : ''}</td>
                  <td>${s.statutPresence ? badgePresence(s.statutPresence) : '<span class="text-muted">non pointé</span>'}</td>
                </tr>`).join('') || '<tr><td colspan="4" class="text-muted" style="padding:1rem">Aucune séance récente</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;

    document.getElementById('pr-date').addEventListener('change', e => { date = e.target.value; load(); });
  }

  window.addPresenceRow = () => {
    const tbody = document.getElementById('pr-tbody');
    if (tbody.querySelector('.empty-state')) tbody.innerHTML = '';
    const opts = apprenantsAll.map(a => `<option value="${a._id}">${a.nom}${a.matiere ? ' — ' + a.matiere.nom : ''}</option>`).join('');
    const id = 'new-' + Date.now();
    tbody.insertAdjacentHTML('beforeend', `
      <tr data-apprenant="" data-debut="" data-fin="" class="pr-new">
        <td><select class="form-select pr-new-app" style="min-width:160px"><option value="">— Choisir —</option>${opts}</select></td>
        <td>—</td>
        <td><input type="time" class="form-control pr-new-debut" style="width:110px"></td>
        <td>${Object.entries(presenceLabels).map(([v, [, l]]) => `<label style="display:inline-flex;align-items:center;gap:.25rem;margin-right:.6rem;font-size:.82rem"><input type="radio" name="pr-${id}" value="${v}"> ${l}</label>`).join('')}</td>
        <td><input class="form-control pr-note"></td>
      </tr>`);
  };

  window.savePresences = async () => {
    const lignes = [];
    document.querySelectorAll('#pr-tbody tr').forEach(tr => {
      let apprenantId = tr.dataset.apprenant;
      let heureDebut = tr.dataset.debut;
      if (tr.classList.contains('pr-new')) {
        apprenantId = tr.querySelector('.pr-new-app')?.value || '';
        heureDebut = tr.querySelector('.pr-new-debut')?.value || '';
      }
      if (!apprenantId) return;
      const checked = tr.querySelector('input[type=radio]:checked');
      lignes.push({
        apprenantId,
        heureDebut: heureDebut || null,
        heureFin: tr.dataset.fin || null,
        statutPresence: checked ? checked.value : null,
        note: tr.querySelector('.pr-note')?.value || null,
      });
    });
    try {
      await api.post('/formation/feuille', { date, lignes });
      toast('Feuille enregistrée', 'success');
      navigateTo('presences');
    } catch (e) { toast(e.message, 'error'); }
  };

  await load();
}

function badgePresence(s) {
  const [cls, label] = presenceLabels[s] || ['secondary', s];
  return `<span class="badge badge-${cls}">${label}</span>`;
}

// ============================================================
// MODAL HELPER
// ============================================================
function openModal(title, bodyHTML, onSave, size = '') {
  const overlay = document.getElementById('modal-overlay');
  const box = overlay.querySelector('.modal-box');
  if (size === 'lg') box.style.maxWidth = '800px';
  else box.style.maxWidth = '600px';

  overlay.querySelector('.modal-title').textContent = title;
  overlay.querySelector('.modal-body').innerHTML = bodyHTML;
  overlay.classList.add('open');

  const saveBtn = overlay.querySelector('#modal-save-btn');
  saveBtn.onclick = async () => {
    try {
      showLoader();
      const result = await onSave();
      if (result !== false) closeModal();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      hideLoader();
    }
  };
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
}
