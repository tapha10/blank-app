import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';

import config from './config/index.js';
import logger from './utils/logger.js';
import { rateLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authMiddleware } from './middleware/auth.js';

// Import des routes
import authRoutes from './routes/auth.js';
import tradingRoutes from './routes/trading.js';
import strategyRoutes from './routes/strategy.js';
import marketRoutes from './routes/market.js';
import dashboardRoutes from './routes/dashboard.js';
import backtestRoutes from './routes/backtest.js';

// Import des services
import { MarketWatcher } from './services/MarketWatcher.js';
import { StrategyEngine } from './services/StrategyEngine.js';
import { RiskManager } from './services/RiskManager.js';
import { TradeExecutor } from './services/TradeExecutor.js';
import { DatabaseService } from './services/DatabaseService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class CryptoTradingServer {
  constructor() {
    this.app = express();
    this.server = http.createServer(this.app);
    this.io = new SocketIOServer(this.server, {
      cors: {
        origin: config.frontend.apiUrl,
        methods: ['GET', 'POST']
      }
    });
    
    this.services = {};
    this.isShuttingDown = false;
  }

  async initialize() {
    try {
      logger.info('🚀 Initialisation du serveur Crypto Trading Platform...');

      // Configuration des middlewares de base
      this.configureMiddlewares();
      
      // Configuration des routes
      this.configureRoutes();
      
      // Configuration des WebSockets
      this.configureWebSockets();
      
      // Initialisation des services
      await this.initializeServices();
      
      // Configuration de la gestion d'erreurs
      this.configureErrorHandling();
      
      logger.info('✅ Serveur initialisé avec succès');
    } catch (error) {
      logger.error('❌ Erreur lors de l\'initialisation du serveur:', error);
      throw error;
    }
  }

  configureMiddlewares() {
    // Sécurité
    this.app.use(helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "https:"],
        },
      },
    }));

    // CORS
    this.app.use(cors({
      origin: config.frontend.apiUrl,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
    }));

    // Compression
    this.app.use(compression());

    // Parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Rate limiting
    this.app.use(rateLimiter);

    // Logs des requêtes
    this.app.use((req, res, next) => {
      logger.info(`${req.method} ${req.path} - ${req.ip}`);
      next();
    });

    // Health check
    this.app.get('/health', (req, res) => {
      res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: process.env.npm_package_version || '1.0.0'
      });
    });
  }

  configureRoutes() {
    const apiPrefix = `/api/${config.app.apiVersion}`;

    // Routes publiques
    this.app.use(`${apiPrefix}/auth`, authRoutes);
    
    // Routes protégées
    this.app.use(`${apiPrefix}/trading`, authMiddleware, tradingRoutes);
    this.app.use(`${apiPrefix}/strategy`, authMiddleware, strategyRoutes);
    this.app.use(`${apiPrefix}/market`, authMiddleware, marketRoutes);
    this.app.use(`${apiPrefix}/dashboard`, authMiddleware, dashboardRoutes);
    this.app.use(`${apiPrefix}/backtest`, authMiddleware, backtestRoutes);

    // Statiques (si nécessaire)
    this.app.use('/static', express.static(path.join(__dirname, '../public')));

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Route non trouvée',
        message: `La route ${req.originalUrl} n'existe pas`,
        timestamp: new Date().toISOString()
      });
    });
  }

  configureWebSockets() {
    this.io.use((socket, next) => {
      // Authentification WebSocket si nécessaire
      const token = socket.handshake.auth.token;
      if (token) {
        // Vérifier le token JWT ici
        // Pour l'instant, on accepte toutes les connexions
        next();
      } else {
        next();
      }
    });

    this.io.on('connection', (socket) => {
      logger.info(`Client connecté via WebSocket: ${socket.id}`);

      // Rejoindre les channels par défaut
      socket.join('market-data');
      socket.join('trading-updates');

      // Événements personnalisés
      socket.on('subscribe-market', (pairs) => {
        socket.join(`market-${pairs.join('-')}`);
        logger.info(`Client ${socket.id} abonné aux paires: ${pairs.join(', ')}`);
      });

      socket.on('subscribe-strategy', (strategyId) => {
        socket.join(`strategy-${strategyId}`);
        logger.info(`Client ${socket.id} abonné à la stratégie: ${strategyId}`);
      });

      socket.on('disconnect', () => {
        logger.info(`Client déconnecté: ${socket.id}`);
      });
    });

    // Stocker l'instance io pour l'utiliser dans les services
    this.app.set('socketio', this.io);
  }

  async initializeServices() {
    logger.info('🔧 Initialisation des services...');

    try {
      // Service de base de données
      this.services.database = new DatabaseService();
      await this.services.database.initialize();

      // Market Watcher
      this.services.marketWatcher = new MarketWatcher(this.io);
      await this.services.marketWatcher.initialize();

      // Risk Manager
      this.services.riskManager = new RiskManager();
      await this.services.riskManager.initialize();

      // Trade Executor
      this.services.tradeExecutor = new TradeExecutor();
      await this.services.tradeExecutor.initialize();

      // Strategy Engine
      this.services.strategyEngine = new StrategyEngine(
        this.services.marketWatcher,
        this.services.riskManager,
        this.services.tradeExecutor,
        this.io
      );
      await this.services.strategyEngine.initialize();

      // Démarrer les services en temps réel
      await this.startRealTimeServices();

      logger.info('✅ Tous les services initialisés avec succès');
    } catch (error) {
      logger.error('❌ Erreur lors de l\'initialisation des services:', error);
      throw error;
    }
  }

  async startRealTimeServices() {
    // Démarrer la surveillance du marché
    this.services.marketWatcher.startWatching();

    // Démarrer le moteur de stratégies
    this.services.strategyEngine.start();

    logger.info('🔄 Services temps réel démarrés');
  }

  configureErrorHandling() {
    // Middleware de gestion d'erreurs
    this.app.use(errorHandler);

    // Gestion des erreurs non capturées
    process.on('uncaughtException', (error) => {
      logger.error('Erreur non capturée:', error);
      this.gracefulShutdown();
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Promesse rejetée non gérée:', reason);
      this.gracefulShutdown();
    });

    // Gestion des signaux d'arrêt
    process.on('SIGTERM', () => {
      logger.info('Signal SIGTERM reçu, arrêt gracieux...');
      this.gracefulShutdown();
    });

    process.on('SIGINT', () => {
      logger.info('Signal SIGINT reçu, arrêt gracieux...');
      this.gracefulShutdown();
    });
  }

  async gracefulShutdown() {
    if (this.isShuttingDown) {
      return;
    }

    this.isShuttingDown = true;
    logger.info('🛑 Début de l\'arrêt gracieux...');

    try {
      // Arrêter les nouveaux trades
      if (this.services.strategyEngine) {
        await this.services.strategyEngine.stop();
      }

      // Fermer les connexions WebSocket
      this.io.close();

      // Arrêter le serveur HTTP
      this.server.close(() => {
        logger.info('✅ Serveur HTTP fermé');
      });

      // Attendre que tous les trades en cours se terminent
      await this.waitForActiveTradesCompletion();

      // Fermer les connexions à la base de données
      if (this.services.database) {
        await this.services.database.close();
      }

      logger.info('✅ Arrêt gracieux terminé');
      process.exit(0);
    } catch (error) {
      logger.error('❌ Erreur lors de l\'arrêt gracieux:', error);
      process.exit(1);
    }
  }

  async waitForActiveTradesCompletion(timeout = 30000) {
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeout) {
      const activeTrades = await this.services.tradeExecutor?.getActiveTrades() || [];
      
      if (activeTrades.length === 0) {
        logger.info('✅ Tous les trades actifs sont terminés');
        return;
      }

      logger.info(`⏳ En attente de ${activeTrades.length} trades actifs...`);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    logger.warn('⚠️ Timeout atteint, arrêt forcé des trades restants');
  }

  async start() {
    try {
      await this.initialize();
      
      this.server.listen(config.app.port, () => {
        logger.info(`
🚀 Crypto Trading Platform démarrée avec succès!
📍 URL: http://localhost:${config.app.port}
🌍 Environnement: ${config.app.env}
📊 API Version: ${config.app.apiVersion}
🔒 Mode Binance: ${config.binance.testnet ? 'TESTNET' : 'PRODUCTION'}
        `);
      });
    } catch (error) {
      logger.error('❌ Impossible de démarrer le serveur:', error);
      process.exit(1);
    }
  }
}

// Démarrage du serveur
const server = new CryptoTradingServer();
server.start().catch((error) => {
  logger.error('❌ Erreur fatale au démarrage:', error);
  process.exit(1);
});

export default server;