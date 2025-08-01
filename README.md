# 🚀 Crypto Trading Platform

Plateforme de trading crypto autonome et intelligente, connectée à Binance Spot & Futures, utilisant l'IA et le Machine Learning pour déployer des stratégies de trading automatisées.

## 📋 Table des Matières

- [✨ Fonctionnalités](#-fonctionnalités)
- [🏗️ Architecture](#️-architecture)
- [🔧 Installation](#-installation)
- [⚙️ Configuration](#️-configuration)
- [🚀 Utilisation](#-utilisation)
- [📊 Dashboard](#-dashboard)
- [🤖 IA et Machine Learning](#-ia-et-machine-learning)
- [📈 Stratégies de Trading](#-stratégies-de-trading)
- [🔒 Sécurité](#-sécurité)
- [📝 API Documentation](#-api-documentation)
- [🧪 Tests](#-tests)
- [🐳 Docker](#-docker)
- [📱 Déploiement](#-déploiement)
- [🤝 Contribution](#-contribution)
- [📄 Licence](#-licence)

## ✨ Fonctionnalités

### 🎯 Trading Intelligent
- **IA décisionnelle** : Validation et déploiement automatique des stratégies
- **ML adaptatif** : Apprentissage continu et optimisation des performances
- **Scalping haute fréquence** : Détection d'opportunités en temps réel
- **Gestion du risque dynamique** : Adaptation automatique selon les performances

### 📈 Stratégies Avancées
- **Momentum Trading** : Détection des tendances et breakouts
- **Mean Reversion** : Exploitation des retours à la moyenne
- **Arbitrage** : Profiter des écarts de prix
- **Sentiment Analysis** : Intégration des données fondamentales

### 🔄 Processus de Validation
1. **Backtest** : Test sur données historiques (7-30 jours)
2. **Test Limité** : Déploiement avec 1% du capital
3. **Live Trading** : Activation complète (jusqu'à 5% du capital)

### 🛡️ Sécurité et Gestion des Risques
- Conversion automatique des profits en stablecoins (USDT/USDC)
- Limites de perte journalière configurables
- Stop-loss et take-profit automatiques
- Surveillance continue des performances

## 🏗️ Architecture

```
├── src/                      # Backend Node.js
│   ├── config/              # Configuration
│   ├── middleware/          # Middlewares Express
│   ├── routes/              # Routes API
│   ├── services/            # Services métier
│   │   ├── MarketWatcher.js    # Surveillance marché
│   │   ├── StrategyEngine.js   # Moteur stratégies
│   │   ├── RiskManager.js      # Gestion risques
│   │   ├── TradeExecutor.js    # Exécution trades
│   │   └── DatabaseService.js  # Base de données
│   └── utils/               # Utilitaires
├── frontend/                # Dashboard Next.js
├── ml-engine/              # Moteur ML Python
├── database/               # Schémas et migrations
├── docs/                   # Documentation
└── docker/                 # Configuration Docker
```

### 🌐 Stack Technologique

**Backend**
- Node.js + Express.js
- WebSocket pour temps réel
- Redis pour cache et queues
- Supabase PostgreSQL

**Frontend** 
- Next.js 14 + React
- TypeScript
- Tailwind CSS
- Socket.io client

**Machine Learning**
- Python + FastAPI
- XGBoost, LightGBM
- Pandas, NumPy
- Scikit-learn

**Infrastructure**
- Docker + Docker Compose
- Binance API (Spot & Futures)
- APIs externes (CryptoPanic, LunarCrush, etc.)

## 🔧 Installation

### Prérequis

- **Node.js** >= 18.0.0
- **Python** >= 3.9
- **Docker** & Docker Compose
- **Git**
- Compte **Binance** avec API Keys
- Projet **Supabase**

### 1. Clone du Repository

```bash
git clone https://github.com/your-username/crypto-trading-platform.git
cd crypto-trading-platform
```

### 2. Installation des Dépendances

```bash
# Dépendances du projet principal
npm install

# Frontend
cd frontend && npm install && cd ..

# ML Engine
cd ml-engine && pip install -r requirements.txt && cd ..
```

### 3. Configuration de l'Environnement

```bash
# Copier le fichier d'exemple
cp .env.example .env

# Éditer le fichier .env avec vos configurations
nano .env
```

## ⚙️ Configuration

### 🔑 Variables d'Environnement Essentielles

```bash
# ===========================================
# BINANCE API (OBLIGATOIRE)
# ===========================================
BINANCE_API_KEY=your_binance_api_key_here
BINANCE_SECRET_KEY=your_binance_secret_key_here
BINANCE_TESTNET=true

# ===========================================
# SUPABASE (OBLIGATOIRE)
# ===========================================
SUPABASE_URL=your_supabase_project_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# ===========================================
# SÉCURITÉ (OBLIGATOIRE)
# ===========================================
JWT_SECRET=your_super_secret_jwt_key_here_minimum_256_bits

# ===========================================
# REDIS (RECOMMANDÉ)
# ===========================================
REDIS_URL=redis://localhost:6379
```

### 🗄️ Configuration Supabase

1. **Créer un projet Supabase** : [supabase.com](https://supabase.com)

2. **Exécuter le schéma SQL** :
```bash
# Dans le SQL Editor de Supabase
cat database/supabase_schema.sql
# Copier et exécuter le contenu
```

3. **Configurer l'authentification** :
   - Activer l'authentification par email
   - Configurer les URL de redirection
   - Activer RLS (Row Level Security)

### 🔗 Configuration Binance API

1. **Créer les API Keys** :
   - Connectez-vous à [Binance](https://binance.com)
   - Allez dans Account > API Management
   - Créer une nouvelle API Key

2. **Permissions requises** :
   - ✅ Enable Reading
   - ✅ Enable Spot & Margin Trading
   - ✅ Enable Futures Trading
   - ❌ Enable Withdrawals (NON recommandé)

3. **Restriction IP** (recommandé) :
   - Ajouter l'IP de votre serveur
   - Activer "Restrict access to trusted IPs only"

### 🌐 APIs Externes (Optionnel)

Pour l'IA fondamentale, configurez ces APIs :

```bash
# CryptoPanic (News)
CRYPTOPANIC_API_KEY=your_key

# LunarCrush (Sentiment)
LUNARCRUSH_API_KEY=your_key

# Santiment (On-chain data)
SANTIMENT_API_KEY=your_key

# CoinGecko (Market data)
COINGECKO_API_KEY=your_key
```

## 🚀 Utilisation

### Démarrage Rapide

```bash
# Démarrer tous les services
npm run dev

# Ou démarrer individuellement
npm run dev:backend    # Backend + API
npm run dev:frontend   # Dashboard Next.js
npm run dev:ml         # ML Engine Python
```

### 🌐 URLs d'Accès

- **Dashboard** : http://localhost:3001
- **API Backend** : http://localhost:3000
- **ML Engine** : http://localhost:8001
- **API Docs** : http://localhost:3000/api/docs

### 📱 Premier Démarrage

1. **Créer un compte** :
```bash
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "your-email@example.com",
    "password": "your-secure-password"
  }'
```

2. **Se connecter** :
```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "your-email@example.com",
    "password": "your-secure-password"
  }'
```

3. **Accéder au dashboard** et configurer vos paramètres de trading

## 📊 Dashboard

Le dashboard Next.js offre une interface complète pour :

### 📈 Vue Temps Réel
- Capital total et P&L journalier
- Stratégies actives et en test
- Graphiques de performance
- Alertes et notifications

### ⚙️ Configuration
- Paramètres de risque
- Capital alloué par stratégie
- Préférences de trading
- Gestion des API keys

### 📋 Historique
- Tous les trades exécutés
- Performances par stratégie
- Backtests et analyses
- Logs système détaillés

### 🎛️ Contrôles
- Démarrer/arrêter les stratégies
- Ajuster les paramètres en temps réel
- Mode urgence (arrêt d'urgence)
- Conversion manuelle en stablecoin

## 🤖 IA et Machine Learning

### 🧠 Architecture ML

Le système ML est composé de plusieurs modules :

#### 📊 Analyse Technique
- **Indicateurs** : EMA, RSI, VWAP, Bollinger Bands
- **Patterns** : Support/Résistance, Triangles, Channels
- **Momentum** : MACD, Stochastic, Williams %R
- **Volume** : OBV, Volume Profile, VWAP

#### 📰 Analyse Fondamentale
- **News Analysis** : CryptoPanic, NewsAPI
- **Sentiment** : Twitter, Reddit via LunarCrush
- **On-chain** : Santiment metrics
- **Market Data** : CoinGecko, CMC

#### 🤖 Modèles ML
- **XGBoost** : Classification des signaux
- **LSTM** : Prédiction des prix
- **Random Forest** : Ensemble learning
- **SVM** : Support Vector Machines

### 🔄 Cycle d'Apprentissage

1. **Collecte** : Données marché + fondamentales
2. **Preprocessing** : Nettoyage et feature engineering
3. **Training** : Entraînement des modèles
4. **Validation** : Backtesting et métriques
5. **Déploiement** : Mise en production si performant
6. **Monitoring** : Suivi continu des performances

### 📈 Métriques de Performance

- **Accuracy** : Précision des prédictions
- **Sharpe Ratio** : Rendement ajusté au risque
- **Win Rate** : Pourcentage de trades gagnants
- **Profit Factor** : Ratio profits/pertes
- **Max Drawdown** : Perte maximale

## 📈 Stratégies de Trading

### ⚡ Scalping (Haute Fréquence)
```javascript
// Exemple de paramètres scalping
{
  "timeframe": "1m",
  "rsiPeriod": 14,
  "rsiOverbought": 70,
  "rsiOversold": 30,
  "volumeThreshold": 1.5,
  "maxHoldTime": 300, // 5 minutes
  "profitTarget": 0.3, // 0.3%
  "stopLoss": 0.2 // 0.2%
}
```

### 📊 Momentum Trading
```javascript
// Exemple de paramètres momentum
{
  "timeframe": "5m",
  "emaPeriods": [9, 21, 50],
  "volumeConfirmation": true,
  "breakoutThreshold": 0.5, // 0.5%
  "trendConfirmation": 3, // 3 bougies
  "profitTarget": 1.0, // 1%
  "stopLoss": 0.5 // 0.5%
}
```

### 🔄 Mean Reversion
```javascript
// Exemple de paramètres mean reversion
{
  "timeframe": "15m",
  "bollingerPeriod": 20,
  "bollingerStdDev": 2,
  "rsiFilter": true,
  "volumeConfirmation": false,
  "profitTarget": 0.8, // 0.8%
  "stopLoss": 0.4 // 0.4%
}
```

### 📝 Création de Stratégies Personnalisées

```javascript
// POST /api/v1/strategies
{
  "name": "Ma Stratégie Custom",
  "type": "momentum",
  "symbols": ["BTCUSDT", "ETHUSDT"],
  "parameters": {
    "timeframe": "5m",
    "indicators": {
      "ema": { "periods": [9, 21] },
      "rsi": { "period": 14, "overbought": 70, "oversold": 30 }
    },
    "entry": {
      "conditions": ["ema_cross", "rsi_oversold"],
      "volumeConfirmation": true
    },
    "exit": {
      "profitTarget": 0.8,
      "stopLoss": 0.4,
      "timeStop": 1800 // 30 minutes
    }
  },
  "riskSettings": {
    "maxRiskPerTrade": 0.02, // 2%
    "maxConcurrentTrades": 3,
    "dailyLossLimit": 0.05 // 5%
  }
}
```

## 🔒 Sécurité

### 🛡️ Mesures de Sécurité Implémentées

#### 🔐 Authentification & Autorisation
- JWT tokens avec expiration
- Rate limiting par utilisateur
- Blacklist des tokens révoqués
- Permissions granulaires

#### 🏦 Sécurité des Fonds
- API Keys Binance en lecture seule recommandée
- Pas de permissions de retrait
- Conversion automatique en stablecoins
- Limites de trading configurables

#### 🌐 Sécurité Réseau
- HTTPS obligatoire en production
- CORS configuré strictement
- Headers de sécurité (Helmet.js)
- Validation des entrées (Joi)

#### 📊 Monitoring & Logs
- Logs complets de toutes les actions
- Alertes en temps réel
- Monitoring des performances
- Backup automatique des données

### ⚠️ Recommandations de Sécurité

1. **API Keys Binance** :
   - Utilisez des API Keys dédiées
   - Restriction IP obligatoire
   - Pas de permissions de retrait
   - Rotation régulière des clés

2. **Environnement** :
   - Variables d'environnement sécurisées
   - Pas de secrets dans le code
   - Chiffrement des données sensibles
   - Backup chiffré

3. **Trading** :
   - Commencez avec le testnet
   - Capital de test limité
   - Surveillance constante
   - Arrêt d'urgence accessible

## 📝 API Documentation

### 🔗 Endpoints Principaux

#### Authentification
```bash
POST /api/v1/auth/register    # Inscription
POST /api/v1/auth/login       # Connexion
POST /api/v1/auth/logout      # Déconnexion
POST /api/v1/auth/refresh     # Renouveler token
```

#### Stratégies
```bash
GET    /api/v1/strategies     # Lister stratégies
POST   /api/v1/strategies     # Créer stratégie
GET    /api/v1/strategies/:id # Détails stratégie
PUT    /api/v1/strategies/:id # Modifier stratégie
DELETE /api/v1/strategies/:id # Supprimer stratégie
```

#### Trading
```bash
GET  /api/v1/trading/positions    # Positions actuelles
GET  /api/v1/trading/orders       # Ordres en cours
GET  /api/v1/trading/history      # Historique trades
POST /api/v1/trading/emergency-stop # Arrêt d'urgence
```

#### Données de Marché
```bash
GET /api/v1/market/pairs          # Paires disponibles
GET /api/v1/market/ticker/:symbol # Prix en temps réel
GET /api/v1/market/depth/:symbol  # Carnet d'ordres
GET /api/v1/market/history/:symbol # Données historiques
```

#### Backtesting
```bash
POST /api/v1/backtest/run         # Lancer backtest
GET  /api/v1/backtest/:id         # Résultats backtest
GET  /api/v1/backtest/user        # Backtests utilisateur
```

### 📊 WebSocket Events

```javascript
// Connexion WebSocket
const socket = io('ws://localhost:3000');

// Événements disponibles
socket.on('ticker', (data) => {
  // Prix en temps réel
});

socket.on('trade', (data) => {
  // Nouveaux trades
});

socket.on('strategy-update', (data) => {
  // Mise à jour stratégies
});

socket.on('alert', (data) => {
  // Alertes importantes
});
```

## 🧪 Tests

### Lancer les Tests

```bash
# Tests unitaires
npm test

# Tests d'intégration
npm run test:integration

# Tests end-to-end
npm run test:e2e

# Coverage
npm run test:coverage
```

### 🔄 Tests de Backtesting

```bash
# Test rapide sur 7 jours
npm run test:backtest -- --days=7 --strategy=momentum

# Test complet sur 30 jours
npm run test:backtest -- --days=30 --all-strategies
```

## 🐳 Docker

### 🚀 Démarrage avec Docker

```bash
# Build et démarrage
docker-compose up -d

# Logs
docker-compose logs -f

# Arrêt
docker-compose down
```

### 📦 Services Docker

```yaml
# docker-compose.yml
services:
  backend:      # API Node.js
  frontend:     # Dashboard Next.js
  ml-engine:    # Python ML API
  redis:        # Cache et queues
  postgres:     # Base de données locale (optionnel)
```

### 🔧 Configuration Production

```bash
# Variables d'environnement production
cp .env.example .env.production

# Build pour production
docker-compose -f docker-compose.prod.yml up -d
```

## 📱 Déploiement

### ☁️ Déploiement Cloud

#### Vercel (Frontend)
```bash
# Installer Vercel CLI
npm i -g vercel

# Déployer le frontend
cd frontend && vercel --prod
```

#### Railway/Render (Backend)
```bash
# Variables d'environnement à configurer
BINANCE_API_KEY
BINANCE_SECRET_KEY
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
JWT_SECRET
REDIS_URL
```

#### Google Cloud/AWS (ML Engine)
```bash
# Dockerfile pour ML Engine
docker build -t crypto-ml-engine ./ml-engine
docker tag crypto-ml-engine gcr.io/your-project/crypto-ml-engine
docker push gcr.io/your-project/crypto-ml-engine
```

### 🔒 Configuration Production

1. **Variables d'environnement** :
   - Tous les secrets dans le provider cloud
   - Pas de valeurs par défaut en production
   - Rotation régulière des clés

2. **Base de données** :
   - Supabase Pro ou Enterprise
   - Backup automatique activé
   - Réplication géographique

3. **Monitoring** :
   - Logs centralisés (Winston + Cloud Logging)
   - Métriques de performance
   - Alertes automatiques

## 🤝 Contribution

### 🔄 Workflow de Contribution

1. **Fork** le repository
2. **Créer** une branche feature (`git checkout -b feature/AmazingFeature`)
3. **Commit** vos changements (`git commit -m 'Add AmazingFeature'`)
4. **Push** vers la branche (`git push origin feature/AmazingFeature`)
5. **Ouvrir** une Pull Request

### 📋 Guidelines

- **Code Style** : ESLint + Prettier
- **Commits** : Convention Conventional Commits
- **Tests** : Coverage minimum 80%
- **Documentation** : JSDoc pour les fonctions

### 🐛 Report de Bugs

Utilisez les [GitHub Issues](https://github.com/your-username/crypto-trading-platform/issues) avec :
- Description détaillée
- Étapes de reproduction
- Logs d'erreur
- Configuration utilisée

## 📄 Licence

Ce projet est sous licence MIT. Voir le fichier [LICENSE](LICENSE) pour plus de détails.

## ⚠️ Avertissements

1. **Trading à vos risques** : Le trading de cryptomonnaies est risqué
2. **Pas de garantie** : Aucune garantie de profits
3. **Capital de test** : Commencez avec des montants que vous pouvez perdre
4. **Surveillance** : Surveillez toujours vos positions
5. **Légalité** : Vérifiez la légalité dans votre juridiction

## 🆘 Support

- **Documentation** : [docs/](docs/)
- **Discord** : [Lien Discord](#)
- **Email** : support@crypto-trading-platform.com
- **Issues** : [GitHub Issues](https://github.com/your-username/crypto-trading-platform/issues)

---

**Fait avec ❤️ pour la communauté crypto**

*Ce projet est éducatif et ne constitue pas un conseil financier. Tradez de manière responsable.*
