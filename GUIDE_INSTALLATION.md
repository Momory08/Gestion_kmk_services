# KMK Prestation Services — Guide d'Installation

## Prérequis
- Node.js v18+
- MongoDB Atlas (compte gratuit sur mongodb.com) ou MongoDB local
- Git

---

## Structure du projet
```
KMK_Prestation_Services/
├── backend/          ← API Node.js + Express
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   ├── utils/
│   ├── server.js
│   └── .env          ← À configurer
└── frontend/
    └── public/       ← HTML/CSS/JS (SPA)
        └── index.html
```

---

## 1. Configuration MongoDB Atlas

1. Créer un compte sur [mongodb.com](https://mongodb.com)
2. Créer un cluster gratuit (M0)
3. Créer un utilisateur base de données
4. Autoriser votre IP (ou 0.0.0.0/0 pour tout autoriser)
5. Copier l'URI de connexion

---

## 2. Configuration du Backend

```bash
cd backend

# Installer les dépendances
npm install

# Configurer l'environnement
cp .env.example .env
```

Éditer `backend/.env` :
```env
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/kmk_prestation
JWT_SECRET=une_cle_tres_longue_et_aleatoire_ici
CLIENT_URL=http://localhost:3001
```

### Initialiser la base de données
```bash
node utils/seedAdmin.js
```
Crée : `admin@kmk.com` / `Admin@2024`

### Démarrer le serveur
```bash
npm run dev    # développement (avec nodemon)
npm start      # production
```
Serveur disponible sur : http://localhost:5000

---

## 3. Lancer le Frontend

Le frontend est une SPA (Single Page Application) en HTML/JS pur.

**Option A — Serveur de développement simple :**
```bash
# Depuis la racine du projet
node serve-preview.js
```
Ouvrir : http://localhost:3001

**Option B — Avec npx serve :**
```bash
npx serve frontend/public -l 3001
```

---

## 4. Déploiement en ligne sur Render (gratuit)

Un **seul service** Node héberge à la fois l'API et le frontend. La base reste sur Turso.

### Option A — Blueprint (le plus simple)
1. Pousser le code sur GitHub (fait).
2. Sur [render.com](https://render.com) : **New → Blueprint**, choisir le dépôt.
   Render lit `render.yaml` et crée le service.
3. Render demande 3 valeurs (les mêmes que `backend/.env`) :
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
   - `CLIENT_URL` → mettre l'URL du service après le 1er déploiement
     (ex. `https://kmk-gestion.onrender.com`), puis **Manual Deploy → Deploy latest**.
4. `JWT_SECRET` est généré automatiquement. `NODE_ENV=production` est déjà défini.

### Option B — Web Service manuel
- **Root Directory** : `backend`
- **Build Command** : `npm install && npm run db:migrate && npm run seed`
- **Start Command** : `node server.js`
- **Health Check Path** : `/api/health`
- Variables : `NODE_ENV=production`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`,
  `JWT_SECRET` (chaîne longue aléatoire), `CLIENT_URL` (l'URL du service).

### Après le déploiement
- Ouvrir `https://<votre-service>.onrender.com` → écran de connexion.
- Se connecter en `admin@kmk.com` / `Admin@2024`, **changer le mot de passe**.
- Créer les comptes des gérants (Administration → Utilisateurs → Nouvel utilisateur).
- Note : sur le plan gratuit, le service se met en veille après ~15 min sans trafic
  (premier chargement ~30 s ensuite). Turso en région Frankfurt = bien plus rapide.

---

## 5. Déploiement sur VPS Linux

```bash
# Installer Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Installer PM2
sudo npm install -g pm2

# Cloner le projet
git clone votre-repo
cd KMK_Prestation_Services/backend

# Installer et configurer
npm install
nano .env   # configurer les variables

# Initialiser la BDD
node utils/seedAdmin.js

# Démarrer avec PM2
pm2 start server.js --name kmk-backend
pm2 startup
pm2 save

# Nginx pour le frontend
sudo apt install nginx
# Copier frontend/public dans /var/www/html/kmk/
```

**Configuration Nginx :**
```nginx
server {
    listen 80;
    server_name votre-domaine.com;

    # Frontend
    root /var/www/html/kmk;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy vers le backend
    location /api/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
    }
}
```

---

## 6. Première connexion

1. Ouvrir l'application dans le navigateur
2. Se connecter avec : `admin@kmk.com` / `Admin@2024`
3. Aller dans **Paramètres** → changer le mot de passe
4. Configurer le nom de l'entreprise, logo, devise

---

## Modules disponibles

| Module | URL Sidebar | Rôle requis |
|--------|-------------|-------------|
| Tableau de bord | Dashboard | Tous |
| Clients | /clients | Tous |
| Prestations | /prestations | Tous (CRUD: Admin) |
| Factures | /factures | Tous |
| Recettes | /recettes | Tous |
| Dépenses | /depenses | Tous |
| Rapports PDF/Excel | /rapports | Tous |
| Employés | /employes | Tous (CRUD: Admin) |
| Stocks | /stocks | Tous (CRUD: Admin) |
| Utilisateurs | /users | Admin |
| Journal | /journal | Admin |
| Paramètres | /parametres | Tous (modif: Admin) |

---

## API REST — Endpoints principaux

```
POST   /api/auth/login
GET    /api/dashboard
GET    /api/clients
POST   /api/clients
PUT    /api/clients/:id
DELETE /api/clients/:id
GET    /api/factures
POST   /api/factures
GET    /api/factures/:id/pdf
GET    /api/depenses
POST   /api/depenses
GET    /api/recettes
POST   /api/recettes
GET    /api/stocks
POST   /api/stocks/:id/mouvement
GET    /api/rapports?type=jour|semaine|mois|annee
GET    /api/rapports/pdf?type=...
GET    /api/rapports/excel?type=...
GET    /api/parametres
PUT    /api/parametres
```

---

*Développé pour KMK Prestation Services — Gestion complète d'une entreprise informatique*
