import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { AuthenticationError, AuthorizationError } from './errorHandler.js';
import config from '../config/index.js';
import logger from '../utils/logger.js';
import { DatabaseService } from '../services/DatabaseService.js';

const db = new DatabaseService();

// Middleware d'authentification principal
export const authMiddleware = async (req, res, next) => {
  try {
    const token = extractToken(req);
    
    if (!token) {
      throw new AuthenticationError('Token manquant');
    }

    // Vérifier et décoder le token
    const decoded = jwt.verify(token, config.security.jwtSecret);
    
    // Récupérer l'utilisateur complet depuis la base de données
    const user = await db.getUserById(decoded.userId);
    
    if (!user) {
      throw new AuthenticationError('Utilisateur non trouvé');
    }

    if (!user.is_active) {
      throw new AuthenticationError('Compte désactivé');
    }

    // Ajouter l'utilisateur à la requête
    req.user = user;
    req.token = token;

    logger.debug(`Utilisateur authentifié: ${user.id} (${user.email})`);
    next();

  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      next(new AuthenticationError('Token invalide'));
    } else if (error.name === 'TokenExpiredError') {
      next(new AuthenticationError('Token expiré'));
    } else {
      next(error);
    }
  }
};

// Middleware d'authentification optionnel
export const optionalAuthMiddleware = async (req, res, next) => {
  try {
    const token = extractToken(req);
    
    if (token) {
      const decoded = jwt.verify(token, config.security.jwtSecret);
      const user = await db.getUserById(decoded.userId);
      
      if (user && user.is_active) {
        req.user = user;
        req.token = token;
      }
    }

    next();
  } catch (error) {
    // En cas d'erreur avec l'auth optionnelle, on continue sans utilisateur
    logger.debug('Auth optionnelle échouée:', error.message);
    next();
  }
};

// Middleware de vérification des rôles
export const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }

    if (!roles.includes(req.user.role)) {
      logger.warn(`Accès refusé: utilisateur ${req.user.id} (rôle: ${req.user.role}) a tenté d'accéder à une ressource nécessitant: ${roles.join(', ')}`);
      return next(new AuthorizationError(`Rôle requis: ${roles.join(' ou ')}`));
    }

    next();
  };
};

// Middleware de vérification des permissions
export const requirePermission = (permission) => {
  return async (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }

    try {
      const hasPermission = await checkUserPermission(req.user.id, permission);
      
      if (!hasPermission) {
        logger.warn(`Permission refusée: utilisateur ${req.user.id} n'a pas la permission '${permission}'`);
        return next(new AuthorizationError(`Permission requise: ${permission}`));
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// Middleware pour vérifier la propriété des ressources
export const requireOwnership = (resourceParam = 'id') => {
  return async (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }

    try {
      const resourceId = req.params[resourceParam];
      const isOwner = await checkResourceOwnership(req.user.id, resourceId, req.route.path);
      
      if (!isOwner && req.user.role !== 'admin') {
        logger.warn(`Propriété refusée: utilisateur ${req.user.id} a tenté d'accéder à la ressource ${resourceId}`);
        return next(new AuthorizationError('Vous n\'êtes pas propriétaire de cette ressource'));
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// Middleware pour limiter l'accès aux comptes premium
export const requirePremium = (req, res, next) => {
  if (!req.user) {
    return next(new AuthenticationError());
  }

  const premiumPlans = ['premium', 'pro'];
  
  if (!premiumPlans.includes(req.user.plan)) {
    logger.warn(`Accès premium refusé: utilisateur ${req.user.id} (plan: ${req.user.plan})`);
    return next(new AuthorizationError('Abonnement premium requis'));
  }

  next();
};

// Fonction utilitaire pour extraire le token
const extractToken = (req) => {
  // Vérifier l'header Authorization
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }

  // Vérifier les cookies
  if (req.cookies && req.cookies.auth_token) {
    return req.cookies.auth_token;
  }

  // Vérifier les paramètres de requête (moins sécurisé, pour le développement)
  if (req.query.token && config.app.env === 'development') {
    return req.query.token;
  }

  return null;
};

// Fonction pour générer un token JWT
export const generateToken = (user) => {
  const payload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    plan: user.plan,
    iat: Math.floor(Date.now() / 1000)
  };

  const options = {
    expiresIn: config.security.jwtExpiresIn,
    issuer: config.app.name,
    audience: config.app.name
  };

  return jwt.sign(payload, config.security.jwtSecret, options);
};

// Fonction pour générer un refresh token
export const generateRefreshToken = (user) => {
  const payload = {
    userId: user.id,
    type: 'refresh',
    iat: Math.floor(Date.now() / 1000)
  };

  const options = {
    expiresIn: '7d', // Refresh token valide 7 jours
    issuer: config.app.name,
    audience: config.app.name
  };

  return jwt.sign(payload, config.security.jwtSecret, options);
};

// Fonction pour hasher un mot de passe
export const hashPassword = async (password) => {
  try {
    const salt = await bcrypt.genSalt(config.security.bcryptRounds);
    return await bcrypt.hash(password, salt);
  } catch (error) {
    logger.error('Erreur lors du hashage du mot de passe:', error);
    throw error;
  }
};

// Fonction pour vérifier un mot de passe
export const verifyPassword = async (password, hashedPassword) => {
  try {
    return await bcrypt.compare(password, hashedPassword);
  } catch (error) {
    logger.error('Erreur lors de la vérification du mot de passe:', error);
    throw error;
  }
};

// Fonction pour vérifier les permissions utilisateur
const checkUserPermission = async (userId, permission) => {
  try {
    // Récupérer les permissions de l'utilisateur depuis la base de données
    const userPermissions = await db.getUserPermissions(userId);
    return userPermissions.includes(permission);
  } catch (error) {
    logger.error(`Erreur lors de la vérification de permission ${permission} pour l'utilisateur ${userId}:`, error);
    return false;
  }
};

// Fonction pour vérifier la propriété d'une ressource
const checkResourceOwnership = async (userId, resourceId, resourceType) => {
  try {
    // Déterminer le type de ressource basé sur la route
    let tableName;
    if (resourceType.includes('trading')) {
      tableName = 'trades';
    } else if (resourceType.includes('strategy')) {
      tableName = 'strategies';
    } else if (resourceType.includes('portfolio')) {
      tableName = 'portfolios';
    } else {
      return false;
    }

    const resource = await db.getResourceById(tableName, resourceId);
    return resource && resource.user_id === userId;
  } catch (error) {
    logger.error(`Erreur lors de la vérification de propriété pour la ressource ${resourceId}:`, error);
    return false;
  }
};

// Middleware pour blacklister les tokens
export const blacklistToken = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (token) {
      // Ajouter le token à la blacklist avec une expiration
      const decoded = jwt.decode(token);
      const expiresAt = new Date(decoded.exp * 1000);
      
      await db.blacklistToken(token, expiresAt);
      logger.info(`Token blacklisté pour l'utilisateur ${req.user?.id}`);
    }
    next();
  } catch (error) {
    logger.error('Erreur lors de la blacklist du token:', error);
    next(error);
  }
};

// Middleware pour vérifier si un token est blacklisté
export const checkBlacklistMiddleware = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (token) {
      const isBlacklisted = await db.isTokenBlacklisted(token);
      if (isBlacklisted) {
        return next(new AuthenticationError('Token invalidé'));
      }
    }
    next();
  } catch (error) {
    logger.error('Erreur lors de la vérification de blacklist:', error);
    next(error);
  }
};

// Middleware de rate limiting basé sur l'utilisateur
export const userBasedRateLimit = (maxRequests = 100, windowMs = 60000) => {
  return async (req, res, next) => {
    if (!req.user) {
      return next();
    }

    try {
      const key = `user_rate_limit:${req.user.id}`;
      const current = await db.incrementUserRateLimit(key, windowMs);
      
      if (current > maxRequests) {
        logger.warn(`Rate limit utilisateur dépassé: ${req.user.id} (${current}/${maxRequests})`);
        return next(new AuthorizationError('Limite de requêtes utilisateur dépassée'));
      }

      // Ajouter les headers de rate limit
      res.set({
        'X-RateLimit-Limit': maxRequests,
        'X-RateLimit-Remaining': Math.max(0, maxRequests - current),
        'X-RateLimit-Reset': new Date(Date.now() + windowMs).toISOString()
      });

      next();
    } catch (error) {
      logger.error('Erreur rate limit utilisateur:', error);
      next(error);
    }
  };
};

export default authMiddleware;