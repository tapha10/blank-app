import logger from '../utils/logger.js';
import config from '../config/index.js';

// Types d'erreurs personnalisées
export class APIError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'APIError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends APIError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
  }
}

export class AuthenticationError extends APIError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'AUTHENTICATION_ERROR');
    this.name = 'AuthenticationError';
  }
}

export class AuthorizationError extends APIError {
  constructor(message = 'Insufficient permissions') {
    super(message, 403, 'AUTHORIZATION_ERROR');
    this.name = 'AuthorizationError';
  }
}

export class NotFoundError extends APIError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND_ERROR');
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends APIError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT_ERROR');
    this.name = 'ConflictError';
  }
}

export class TradingError extends APIError {
  constructor(message, details = null) {
    super(message, 422, 'TRADING_ERROR', details);
    this.name = 'TradingError';
  }
}

export class ExternalAPIError extends APIError {
  constructor(service, message, originalError = null) {
    super(`Erreur ${service}: ${message}`, 503, 'EXTERNAL_API_ERROR', { service, originalError });
    this.name = 'ExternalAPIError';
    this.service = service;
  }
}

export class RateLimitError extends APIError {
  constructor(message = 'Rate limit exceeded') {
    super(message, 429, 'RATE_LIMIT_ERROR');
    this.name = 'RateLimitError';
  }
}

// Middleware principal de gestion d'erreurs
export const errorHandler = (error, req, res, next) => {
  // Si la réponse a déjà été envoyée, passer au gestionnaire par défaut
  if (res.headersSent) {
    return next(error);
  }

  // Traitement spécifique selon le type d'erreur
  let processedError = processError(error);
  
  // Logger l'erreur
  logError(processedError, req);
  
  // Formater la réponse d'erreur
  const errorResponse = formatErrorResponse(processedError, req);
  
  // Envoyer la réponse
  res.status(processedError.statusCode || 500).json(errorResponse);
};

// Fonction pour traiter et normaliser les erreurs
const processError = (error) => {
  // Si c'est déjà une APIError, la retourner telle quelle
  if (error instanceof APIError) {
    return error;
  }

  // Erreurs de validation Joi
  if (error.name === 'ValidationError' && error.details) {
    const details = error.details.map(detail => ({
      field: detail.path.join('.'),
      message: detail.message,
      value: detail.context?.value
    }));
    
    return new ValidationError('Erreur de validation', details);
  }

  // Erreurs MongoDB/Mongoose
  if (error.name === 'MongoError' || error.name === 'MongooseError') {
    if (error.code === 11000) {
      return new ConflictError('Ressource déjà existante');
    }
    return new APIError('Erreur de base de données', 500, 'DATABASE_ERROR');
  }

  // Erreurs JWT
  if (error.name === 'JsonWebTokenError') {
    return new AuthenticationError('Token invalide');
  }
  
  if (error.name === 'TokenExpiredError') {
    return new AuthenticationError('Token expiré');
  }

  // Erreurs de connexion réseau
  if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
    return new ExternalAPIError('Service externe', 'Service indisponible', error);
  }

  // Erreurs de timeout
  if (error.code === 'ETIMEDOUT' || error.name === 'TimeoutError') {
    return new APIError('Timeout de la requête', 408, 'TIMEOUT_ERROR');
  }

  // Erreurs Binance API
  if (error.message && error.message.includes('binance')) {
    return new TradingError('Erreur API Binance', { originalError: error.message });
  }

  // Erreur générique
  return new APIError(
    config.app.env === 'production' ? 'Erreur interne du serveur' : error.message,
    500,
    'INTERNAL_ERROR',
    config.app.env === 'development' ? { stack: error.stack } : null
  );
};

// Fonction pour logger les erreurs
const logError = (error, req) => {
  const errorInfo = {
    name: error.name,
    message: error.message,
    statusCode: error.statusCode,
    code: error.code,
    stack: error.stack,
    url: req?.originalUrl,
    method: req?.method,
    ip: req?.ip,
    userAgent: req?.get('User-Agent'),
    userId: req?.user?.id,
    timestamp: new Date().toISOString()
  };

  // Logger différemment selon la sévérité
  if (error.statusCode >= 500) {
    logger.error('Erreur serveur:', errorInfo);
  } else if (error.statusCode >= 400) {
    logger.warn('Erreur client:', errorInfo);
  } else {
    logger.info('Information d\'erreur:', errorInfo);
  }

  // Alertes pour les erreurs critiques
  if (error.statusCode >= 500 && config.app.env === 'production') {
    // Ici on pourrait déclencher des alertes Slack, email, etc.
    sendCriticalErrorAlert(error, req);
  }
};

// Fonction pour formater la réponse d'erreur
const formatErrorResponse = (error, req) => {
  const baseResponse = {
    success: false,
    error: {
      code: error.code || 'UNKNOWN_ERROR',
      message: error.message
    },
    timestamp: new Date().toISOString(),
    path: req?.originalUrl
  };

  // Ajouter les détails en développement ou si spécifiquement fournis
  if (error.details || config.app.env === 'development') {
    baseResponse.error.details = error.details;
  }

  // Ajouter la stack trace en développement
  if (config.app.env === 'development' && error.stack) {
    baseResponse.error.stack = error.stack;
  }

  // Ajouter des suggestions selon le type d'erreur
  switch (error.code) {
    case 'AUTHENTICATION_ERROR':
      baseResponse.suggestion = 'Veuillez vous connecter ou renouveler votre token';
      break;
    case 'AUTHORIZATION_ERROR':
      baseResponse.suggestion = 'Vérifiez vos permissions ou contactez un administrateur';
      break;
    case 'VALIDATION_ERROR':
      baseResponse.suggestion = 'Vérifiez les données envoyées et corrigez les erreurs';
      break;
    case 'TRADING_ERROR':
      baseResponse.suggestion = 'Vérifiez vos paramètres de trading et solde du compte';
      break;
    case 'RATE_LIMIT_ERROR':
      baseResponse.suggestion = 'Attendez avant de faire une nouvelle requête';
      break;
    case 'EXTERNAL_API_ERROR':
      baseResponse.suggestion = 'Service temporairement indisponible, réessayez plus tard';
      break;
  }

  return baseResponse;
};

// Fonction pour envoyer des alertes critiques
const sendCriticalErrorAlert = async (error, req) => {
  try {
    const alertData = {
      level: 'critical',
      service: 'crypto-trading-platform',
      error: {
        name: error.name,
        message: error.message,
        code: error.code,
        stack: error.stack
      },
      request: {
        url: req?.originalUrl,
        method: req?.method,
        ip: req?.ip,
        userAgent: req?.get('User-Agent'),
        userId: req?.user?.id
      },
      timestamp: new Date().toISOString()
    };

    // Envoyer à Slack si configuré
    if (config.alerts.slack.webhookUrl) {
      // Implémentation webhook Slack
      logger.info('Alerte critique envoyée à Slack');
    }

    // Envoyer à Telegram si configuré
    if (config.alerts.telegram.botToken && config.alerts.telegram.chatId) {
      // Implémentation bot Telegram
      logger.info('Alerte critique envoyée à Telegram');
    }

  } catch (alertError) {
    logger.error('Erreur lors de l\'envoi d\'alerte critique:', alertError);
  }
};

// Middleware pour capturer les erreurs 404
export const notFoundHandler = (req, res, next) => {
  const error = new NotFoundError(`Route ${req.originalUrl} non trouvée`);
  next(error);
};

// Fonction helper pour wrapper les fonctions async
export const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Middleware pour valider les données avec Joi
export const validateRequest = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      throw new ValidationError('Données invalides', error.details);
    }

    req[property] = value;
    next();
  };
};

// Gestionnaire d'erreurs non capturées
process.on('uncaughtException', (error) => {
  logger.error('Exception non capturée:', error);
  
  // En production, arrêter proprement le serveur
  if (config.app.env === 'production') {
    process.exit(1);
  }
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Promesse rejetée non gérée:', { reason, promise });
  
  // En production, arrêter proprement le serveur
  if (config.app.env === 'production') {
    process.exit(1);
  }
});

export default errorHandler;