import winston from 'winston';
import path from 'path';
import fs from 'fs';
import config from '../config/index.js';

// Créer le dossier logs s'il n'existe pas
const logsDir = path.dirname(config.logging.filePath);
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Format personnalisé pour les logs
const customFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss.SSS'
  }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    let log = `${timestamp} [${level.toUpperCase()}]`;
    
    // Ajouter des emojis selon le niveau
    switch (level) {
      case 'error':
        log += ' ❌';
        break;
      case 'warn':
        log += ' ⚠️';
        break;
      case 'info':
        log += ' ℹ️';
        break;
      case 'debug':
        log += ' 🐛';
        break;
      default:
        log += ' 📝';
    }
    
    log += ` ${message}`;
    
    // Ajouter la stack trace si c'est une erreur
    if (stack) {
      log += `\n${stack}`;
    }
    
    // Ajouter les métadonnées si présentes
    if (Object.keys(meta).length > 0) {
      log += `\nMeta: ${JSON.stringify(meta, null, 2)}`;
    }
    
    return log;
  })
);

// Configuration des transports
const transports = [
  // Console avec couleurs en développement
  new winston.transports.Console({
    level: config.app.env === 'development' ? 'debug' : 'info',
    format: winston.format.combine(
      winston.format.colorize(),
      customFormat
    )
  }),
  
  // Fichier pour tous les logs
  new winston.transports.File({
    filename: config.logging.filePath,
    level: config.logging.level,
    format: customFormat,
    maxsize: parseSize(config.logging.maxSize),
    maxFiles: config.logging.maxFiles,
    tailable: true
  }),
  
  // Fichier séparé pour les erreurs
  new winston.transports.File({
    filename: path.join(logsDir, 'error.log'),
    level: 'error',
    format: customFormat,
    maxsize: parseSize(config.logging.maxSize),
    maxFiles: config.logging.maxFiles,
    tailable: true
  })
];

// Créer le logger
const logger = winston.createLogger({
  level: config.logging.level,
  format: customFormat,
  transports,
  exitOnError: false,
  handleExceptions: true,
  handleRejections: true
});

// Fonction utilitaire pour parser la taille
function parseSize(size) {
  const units = { b: 1, k: 1024, m: 1048576, g: 1073741824 };
  const match = size.toString().toLowerCase().match(/^(\d+)([bkmg]?)$/);
  if (!match) return 5242880; // 5MB par défaut
  return parseInt(match[1]) * (units[match[2]] || 1);
}

// Méthodes de logging étendues pour le trading
const tradingLogger = {
  // Logs de trading
  trade: (action, symbol, data) => {
    logger.info(`TRADE ${action.toUpperCase()} ${symbol}`, {
      category: 'trading',
      action,
      symbol,
      ...data
    });
  },
  
  // Logs de stratégie
  strategy: (strategyName, action, data) => {
    logger.info(`STRATEGY ${strategyName} - ${action}`, {
      category: 'strategy',
      strategy: strategyName,
      action,
      ...data
    });
  },
  
  // Logs de marché
  market: (message, data) => {
    logger.debug(`MARKET ${message}`, {
      category: 'market',
      ...data
    });
  },
  
  // Logs de risque
  risk: (level, message, data) => {
    const logLevel = level === 'high' ? 'warn' : 'info';
    logger[logLevel](`RISK ${level.toUpperCase()} - ${message}`, {
      category: 'risk',
      riskLevel: level,
      ...data
    });
  },
  
  // Logs d'API externe
  api: (service, action, data) => {
    logger.debug(`API ${service.toUpperCase()} - ${action}`, {
      category: 'api',
      service,
      action,
      ...data
    });
  },
  
  // Logs de performance
  performance: (operation, duration, data) => {
    const level = duration > 1000 ? 'warn' : 'debug';
    logger[level](`PERF ${operation} - ${duration}ms`, {
      category: 'performance',
      operation,
      duration,
      ...data
    });
  },
  
  // Logs de machine learning
  ml: (action, model, data) => {
    logger.info(`ML ${model.toUpperCase()} - ${action}`, {
      category: 'ml',
      model,
      action,
      ...data
    });
  },
  
  // Logs de backtesting
  backtest: (strategy, phase, data) => {
    logger.info(`BACKTEST ${strategy} - ${phase}`, {
      category: 'backtest',
      strategy,
      phase,
      ...data
    });
  }
};

// Merger les méthodes de trading avec le logger standard
Object.assign(logger, tradingLogger);

// Intercepter les erreurs non gérées pour les logger
if (config.app.env === 'production') {
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', error);
  });

  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection at:', { promise, reason });
  });
}

// Créer un middleware express pour logger les requêtes
export const requestLogger = (req, res, next) => {
  const start = Date.now();
  
  // Log de la requête entrante
  logger.info(`→ ${req.method} ${req.path}`, {
    category: 'http',
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    query: req.query,
    body: req.method === 'POST' ? req.body : undefined
  });
  
  // Intercepter la réponse
  const originalSend = res.send;
  res.send = function(data) {
    const duration = Date.now() - start;
    const size = data ? Buffer.byteLength(data) : 0;
    
    logger.info(`← ${req.method} ${req.path} ${res.statusCode} - ${duration}ms`, {
      category: 'http',
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration,
      size,
      ip: req.ip
    });
    
    originalSend.call(this, data);
  };
  
  next();
};

export default logger;