// Toast notifications
function toast(msg, type = 'success') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
  const colors = { success: '#28a745', error: '#dc3545', warning: '#ffc107', info: '#17a2b8' };
  el.innerHTML = `<i class="fas ${icons[type] || icons.info}" style="color:${colors[type]};font-size:1.1rem"></i><span>${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// Format currency
function formatMoney(amount, devise = 'FCFA') {
  return `${Number(amount || 0).toLocaleString('fr-FR')} ${devise}`;
}

// Format date
function formatDate(date, opts = {}) {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('fr-FR', opts);
}

// Format datetime
function formatDateTime(date) {
  if (!date) return '-';
  return new Date(date).toLocaleString('fr-FR');
}

// Confirm dialog
function confirm(msg) {
  return window.confirm(msg);
}

// Loading overlay
function showLoader() { document.getElementById('loading-overlay').classList.add('active'); }
function hideLoader() { document.getElementById('loading-overlay').classList.remove('active'); }

// Pagination helper
function renderPagination(containerId, currentPage, totalPages, onPageChange) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  if (totalPages <= 1) return;

  const btn = (label, page, disabled = false, active = false) => {
    const b = document.createElement('button');
    b.className = `page-btn${active ? ' active' : ''}`;
    b.disabled = disabled;
    b.innerHTML = label;
    if (!disabled && !active) b.onclick = () => onPageChange(page);
    return b;
  };

  container.appendChild(btn('<i class="fas fa-chevron-left"></i>', currentPage - 1, currentPage === 1));
  for (let i = 1; i <= totalPages; i++) {
    if (totalPages > 7 && i > 2 && i < totalPages - 1 && Math.abs(i - currentPage) > 1) {
      if (i === 3 || i === totalPages - 2) { const s = document.createElement('span'); s.textContent = '…'; s.style.padding = '0 4px'; container.appendChild(s); }
      continue;
    }
    container.appendChild(btn(i, i, false, i === currentPage));
  }
  container.appendChild(btn('<i class="fas fa-chevron-right"></i>', currentPage + 1, currentPage === totalPages));
}

// Debounce
function debounce(fn, delay = 350) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

// Status badge
function statusBadge(statut) {
  const map = {
    brouillon: ['secondary', 'Brouillon'],
    envoyee:   ['warning',   'Envoyée'],
    payee:     ['success',   'Payée'],
    annulee:   ['danger',    'Annulée'],
    envoye:    ['primary',   'Envoyé'],
    accepte:   ['success',   'Accepté'],
    refuse:    ['danger',    'Refusé'],
    converti:  ['info',      'Converti'],
    admin:     ['primary',   'Admin'],
    employe:   ['secondary', 'Employé'],
  };
  const [cls, label] = map[statut] || ['secondary', statut];
  return `<span class="badge badge-${cls}">${label}</span>`;
}

// Module labels (cases à cocher dans la page Centres)
const moduleLabels = {
  dashboard: 'Tableau de bord',
  clients: 'Clients',
  prestations: 'Prestations',
  devis: 'Devis',
  factures: 'Factures',
  recettes: 'Recettes',
  depenses: 'Dépenses',
  rapports: 'Rapports',
  employes: 'Employés',
  stocks: 'Stocks',
  apprenants: 'Formation (apprenants, emploi du temps, présences)',
};
const ALL_MODULES = Object.keys(moduleLabels);

// Libellés de page (titre topbar + sidebar) — inclut les sous-pages du module Formation
const pageLabels = {
  apprenants: 'Apprenants',
  planning: 'Emploi du temps',
  presences: 'Présences',
};

// Jours de la semaine (ISO : lundi = 1)
const JOURS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const JOURS_COURT = ['', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const statutApprenantLabels = {
  inscrit: ['secondary', 'Inscrit'],
  en_cours: ['primary', 'En cours'],
  termine: ['success', 'Terminé'],
  abandonne: ['danger', 'Abandon'],
};
const niveauLabels = { debutant: 'Débutant', intermediaire: 'Intermédiaire', avance: 'Avancé' };

const presenceLabels = {
  present: ['success', 'Présent'],
  retard: ['warning', 'Retard'],
  absent: ['danger', 'Absent'],
  excuse: ['secondary', 'Excusé'],
};

// Category labels
const categorieLabels = {
  developpement_web:     'Développement Web',
  maintenance_informatique: 'Maintenance Informatique',
  installation_windows:  'Installation Windows',
  reparation_ordinateurs:'Réparation Ordinateurs',
  reseaux_informatiques: 'Réseaux Informatiques',
  formation_informatique:'Formation Informatique',
  creation_affiches:     'Création Affiches',
  vente_materiel:        'Vente Matériel',
  achat_materiel:        'Achat Matériel',
  transport:             'Transport',
  internet:              'Internet',
  electricite:           'Électricité',
  salaires:              'Salaires',
  loyer:                 'Loyer',
  fournitures:           'Fournitures',
  ordinateurs:           'Ordinateurs',
  claviers:              'Claviers',
  souris:                'Souris',
  disques_durs:          'Disques Durs',
  imprimantes:           'Imprimantes',
  cables_reseau:         'Câbles Réseau',
  autre:                 'Autre',
};
