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

## 4. Déploiement sur Render

### Backend (Web Service)
1. Pousser le code sur GitHub
2. Créer un "Web Service" sur [render.com](https://render.com)
3. Paramètres :
   - **Root Directory** : `backend`
   - **Build Command** : `npm install`
   - **Start Command** : `node server.js`
4. Ajouter les variables d'environnement :
   - `MONGODB_URI` = votre URI Atlas
   - `JWT_SECRET` = clé secrète
   - `NODE_ENV` = production
   - `CLIENT_URL` = URL de votre frontend

### Frontend (Static Site)
1. Créer un "Static Site" sur Render
2. Paramètres :
   - **Root Directory** : `frontend/public`
   - **Publish Directory** : `frontend/public`
3. Mettre à jour `API_BASE` dans `frontend/public/js/api.js` avec l'URL Render du backend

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
