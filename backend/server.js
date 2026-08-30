const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const connectDB = require('./config/db');

connectDB();

const app = express();

// Derrière le proxy HTTPS de l'hébergeur (Render, Railway...) : nécessaire pour
// les cookies `secure` et pour obtenir la vraie IP client (rate-limit, journal).
app.set('trust proxy', 1);

// Sécurité
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));

// Origines autorisées : CLIENT_URL (liste séparée par des virgules) + toujours
// la même origine que le serveur (le frontend est servi par ce serveur en prod).
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(cors((req, cb) => {
  const origin = req.header('Origin');
  const host = req.header('Host');
  const sameOrigin = host && (origin === `https://${host}` || origin === `http://${host}`);
  const ok = !origin || allowedOrigins.includes(origin) || sameOrigin;
  cb(null, { origin: ok, credentials: true });
}));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200 });
app.use('/api/', limiter);

// Middlewares
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan('dev'));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Contrôle de santé (public, pour l'hébergeur)
app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

// Routes API
app.use('/api/auth', require('./routes/auth'));
app.use('/api/services', require('./routes/services'));
app.use('/api/formation', require('./routes/formation'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/clients', require('./routes/clients'));
app.use('/api/prestations', require('./routes/prestations'));
app.use('/api/factures', require('./routes/factures'));
app.use('/api/depenses', require('./routes/depenses'));
app.use('/api/recettes', require('./routes/recettes'));
app.use('/api/employes', require('./routes/employes'));
app.use('/api/stocks', require('./routes/stocks'));
app.use('/api/rapports', require('./routes/rapports'));
app.use('/api/parametres', require('./routes/parametres'));
app.use('/api/journal', require('./routes/journal'));
app.use('/api/devis', require('./routes/devis'));
app.use('/api/users', require('./routes/users'));

// Servir le frontend en production (même origine que l'API)
if (process.env.NODE_ENV === 'production') {
  const frontendDir = path.resolve(__dirname, '../frontend/public');
  app.use(express.static(frontendDir));
  // Toute route non-API renvoie l'app (SPA)
  app.get(/^\/(?!api\/).*/, (req, res) => {
    res.sendFile(path.join(frontendDir, 'index.html'));
  });
  // Route API inconnue -> JSON 404 (pas de HTML)
  app.use('/api', (req, res) => res.status(404).json({ success: false, message: 'Route introuvable' }));
}

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Erreur serveur interne' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Serveur démarré sur le port ${PORT} [${process.env.NODE_ENV || 'development'}]`));
