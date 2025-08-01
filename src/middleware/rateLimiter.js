import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import Redis from 'ioredis';
import config from '../config/index.js';
import logger from '../utils/logger.js';

// Configuration Redis pour le rate limiting
const redisClient = new Redis(config.redis.url, {
  ...config.redis.options,
  retryDelayOnFailover: 100,
  enableOfflineQueue: false
});

redisClient.on('error', (err) => {
  logger.error('Erreur Redis Rate Limiter:', err);
});

redisClient.on('connect', () => {
  logger.info('✅ Redis Rate Limiter connecté');
});

// Rate limiter général
export const rateLimiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
  }),
  windowMs: config.security.rateLimitWindow, // Fenêtre de temps
  max: config.security.rateLimitRequests, // Nombre max de requêtes
  message: {
    error: 'Trop de requêtes',
    message: 'Limite de requêtes dépassée, réessayez plus tard',
    retryAfter: Math.ceil(config.security.rateLimitWindow / 1000)
  },
  standardHeaders: true, // Inclure les headers de rate limit
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn(`Rate limit dépassé pour ${req.ip} sur ${req.path}`, {
      ip: req.ip,
      path: req.path,
      userAgent: req.get('User-Agent')
    });
    
    res.status(429).json({
      error: 'Trop de requêtes',
      message: 'Limite de requêtes dépassée, réessayez plus tard',
      retryAfter: Math.ceil(config.security.rateLimitWindow / 1000)
    });
  },
  skip: (req) => {
    // Ne pas limiter les health checks
    return req.path === '/health' || req.path === '/api/v1/health';
  }
});

// Rate limiter strict pour les endpoints sensibles (trading)
export const strictRateLimiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
  }),
  windowMs: 60000, // 1 minute
  max: 20, // 20 requêtes par minute
  message: {
    error: 'Limite de trading dépassée',
    message: 'Trop de requêtes de trading, attendez avant de réessayer',
    retryAfter: 60
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Utiliser l'ID utilisateur si disponible, sinon l'IP
    return req.user?.id || req.ip;
  },
  handler: (req, res) => {
    logger.warn(`Rate limit strict dépassé pour ${req.user?.id || req.ip} sur ${req.path}`, {
      userId: req.user?.id,
      ip: req.ip,
      path: req.path
    });
    
    res.status(429).json({
      error: 'Limite de trading dépassée',
      message: 'Trop de requêtes de trading, attendez avant de réessayer',
      retryAfter: 60
    });
  }
});

// Rate limiter pour les APIs externes (moins strict)
export const externalApiLimiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
  }),
  windowMs: 60000, // 1 minute
  max: 60, // 60 requêtes par minute
  message: {
    error: 'Limite API externe dépassée',
    message: 'Trop de requêtes vers les APIs externes',
    retryAfter: 60
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Rate limiter pour l'authentification
export const authRateLimiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
  }),
  windowMs: 15 * 60000, // 15 minutes
  max: 5, // 5 tentatives de connexion par 15 minutes
  message: {
    error: 'Trop de tentatives de connexion',
    message: 'Trop de tentatives de connexion, réessayez dans 15 minutes',
    retryAfter: 15 * 60
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.ip + ':' + (req.body?.email || 'unknown');
  },
  handler: (req, res) => {
    logger.warn(`Tentatives de connexion multiples depuis ${req.ip}`, {
      ip: req.ip,
      email: req.body?.email,
      userAgent: req.get('User-Agent')
    });
    
    res.status(429).json({
      error: 'Trop de tentatives de connexion',
      message: 'Trop de tentatives de connexion, réessayez dans 15 minutes',
      retryAfter: 15 * 60
    });
  }
});

// Rate limiter adaptatif basé sur le type d'utilisateur
export const adaptiveRateLimiter = (req, res, next) => {
  // Déterminer les limites basées sur le type d'utilisateur
  let maxRequests = config.security.rateLimitRequests;
  let windowMs = config.security.rateLimitWindow;
  
  if (req.user) {
    switch (req.user.plan) {
      case 'premium':
        maxRequests *= 3;
        break;
      case 'pro':
        maxRequests *= 2;
        break;
      case 'basic':
      default:
        // Limites par défaut
        break;
    }
  }
  
  // Créer un rate limiter dynamique
  const dynamicLimiter = rateLimit({
    store: new RedisStore({
      sendCommand: (...args) => redisClient.call(...args),
    }),
    windowMs,
    max: maxRequests,
    keyGenerator: (req) => {
      return `adaptive:${req.user?.id || req.ip}`;
    },
    message: {
      error: 'Limite adaptative dépassée',
      message: `Limite de ${maxRequests} requêtes par ${windowMs/1000}s dépassée`,
      retryAfter: Math.ceil(windowMs / 1000)
    }
  });
  
  dynamicLimiter(req, res, next);
};

// Middleware pour créer des exemptions temporaires
export const createRateLimitExemption = (exemptionKey, duration = 300000) => {
  return async (req, res, next) => {
    const key = `exemption:${exemptionKey}:${req.user?.id || req.ip}`;
    
    try {
      const isExempt = await redisClient.get(key);
      if (isExempt) {
        // Utilisateur exempté, passer au middleware suivant
        return next();
      }
    } catch (error) {
      logger.error('Erreur lors de la vérification d\'exemption:', error);
    }
    
    // Appliquer le rate limiting normal
    rateLimiter(req, res, next);
  };
};

// Fonction pour accorder une exemption temporaire
export const grantRateLimitExemption = async (exemptionKey, userId, duration = 300000) => {
  const key = `exemption:${exemptionKey}:${userId}`;
  
  try {
    await redisClient.setex(key, Math.ceil(duration / 1000), '1');
    logger.info(`Exemption accordée pour ${userId} sur ${exemptionKey} pendant ${duration}ms`);
    return true;
  } catch (error) {
    logger.error('Erreur lors de l\'octroi d\'exemption:', error);
    return false;
  }
};

// Middleware pour surveiller et alerter sur les patterns suspects
export const rateLimitMonitor = (req, res, next) => {
  const key = `monitor:${req.ip}:${req.path}`;
  
  redisClient.incr(key).then(count => {
    if (count === 1) {
      redisClient.expire(key, 300); // 5 minutes
    }
    
    // Alerter si comportement suspect
    if (count > 500) { // Plus de 500 requêtes sur une même route en 5 minutes
      logger.warn(`Comportement suspect détecté: ${req.ip} - ${count} requêtes sur ${req.path}`, {
        ip: req.ip,
        path: req.path,
        count,
        userAgent: req.get('User-Agent')
      });
      
      // Ici on pourrait déclencher d'autres alertes (email, Slack, etc.)
    }
  }).catch(error => {
    logger.error('Erreur monitoring rate limit:', error);
  });
  
  next();
};

export default rateLimiter;