import { createClient } from '@supabase/supabase-js';
import config from '../config/index.js';
import logger from '../utils/logger.js';
import { APIError } from '../middleware/errorHandler.js';

export class DatabaseService {
  constructor() {
    this.supabase = null;
    this.isInitialized = false;
  }

  async initialize() {
    try {
      logger.info('🔄 Initialisation DatabaseService...');
      
      // Créer le client Supabase
      this.supabase = createClient(
        config.supabase.url,
        config.supabase.serviceRoleKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false
          }
        }
      );

      // Tester la connexion
      await this.testConnection();
      
      // Initialiser les tables si nécessaire
      await this.initializeTables();
      
      this.isInitialized = true;
      logger.info('✅ DatabaseService initialisé');
      
    } catch (error) {
      logger.error('❌ Erreur initialisation DatabaseService:', error);
      throw new APIError('Impossible de se connecter à la base de données', 500, 'DATABASE_CONNECTION_ERROR');
    }
  }

  async testConnection() {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('count')
        .limit(1);
      
      if (error && error.code !== 'PGRST116') { // PGRST116 = table doesn't exist
        throw error;
      }
      
      logger.info('📡 Connexion Supabase établie');
      return true;
    } catch (error) {
      logger.error('❌ Test connexion Supabase échoué:', error);
      throw error;
    }
  }

  async initializeTables() {
    try {
      // Cette méthode créerait les tables nécessaires si elles n'existent pas
      // En production, les migrations seraient gérées séparément
      logger.info('🔧 Vérification des tables...');
      
      // Les tables seront créées via les migrations SQL
      // Ici on peut juste vérifier leur existence
      
    } catch (error) {
      logger.error('❌ Erreur initialisation tables:', error);
      throw error;
    }
  }

  // ==========================================
  // OPÉRATIONS UTILISATEURS
  // ==========================================

  async createUser(userData) {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .insert([{
          email: userData.email,
          password_hash: userData.passwordHash,
          role: userData.role || 'user',
          plan: userData.plan || 'basic',
          is_active: true,
          created_at: new Date().toISOString(),
          settings: userData.settings || {}
        }])
        .select()
        .single();

      if (error) throw error;
      
      logger.info(`Utilisateur créé: ${data.id} (${data.email})`);
      return data;
    } catch (error) {
      logger.error('Erreur création utilisateur:', error);
      throw new APIError('Impossible de créer l\'utilisateur', 500, 'USER_CREATION_ERROR');
    }
  }

  async getUserById(userId) {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return null;
        }
        throw error;
      }

      return data;
    } catch (error) {
      logger.error(`Erreur récupération utilisateur ${userId}:`, error);
      throw new APIError('Impossible de récupérer l\'utilisateur', 500, 'USER_FETCH_ERROR');
    }
  }

  async getUserByEmail(email) {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return null;
        }
        throw error;
      }

      return data;
    } catch (error) {
      logger.error(`Erreur récupération utilisateur par email ${email}:`, error);
      return null;
    }
  }

  async updateUser(userId, updateData) {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .update({
          ...updateData,
          updated_at: new Date().toISOString()
        })
        .eq('id', userId)
        .select()
        .single();

      if (error) throw error;
      
      logger.info(`Utilisateur mis à jour: ${userId}`);
      return data;
    } catch (error) {
      logger.error(`Erreur mise à jour utilisateur ${userId}:`, error);
      throw new APIError('Impossible de mettre à jour l\'utilisateur', 500, 'USER_UPDATE_ERROR');
    }
  }

  // ==========================================
  // OPÉRATIONS STRATÉGIES
  // ==========================================

  async createStrategy(strategyData) {
    try {
      const { data, error } = await this.supabase
        .from('strategies')
        .insert([{
          user_id: strategyData.userId,
          name: strategyData.name,
          type: strategyData.type,
          parameters: strategyData.parameters,
          status: 'inactive',
          phase: 'backtest',
          created_at: new Date().toISOString(),
          performance_metrics: {}
        }])
        .select()
        .single();

      if (error) throw error;
      
      logger.strategy(strategyData.name, 'created', { strategyId: data.id });
      return data;
    } catch (error) {
      logger.error('Erreur création stratégie:', error);
      throw new APIError('Impossible de créer la stratégie', 500, 'STRATEGY_CREATION_ERROR');
    }
  }

  async getStrategiesByUser(userId) {
    try {
      const { data, error } = await this.supabase
        .from('strategies')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error(`Erreur récupération stratégies utilisateur ${userId}:`, error);
      throw new APIError('Impossible de récupérer les stratégies', 500, 'STRATEGIES_FETCH_ERROR');
    }
  }

  async updateStrategyStatus(strategyId, status, phase = null) {
    try {
      const updateData = {
        status,
        updated_at: new Date().toISOString()
      };
      
      if (phase) {
        updateData.phase = phase;
      }

      const { data, error } = await this.supabase
        .from('strategies')
        .update(updateData)
        .eq('id', strategyId)
        .select()
        .single();

      if (error) throw error;
      
      logger.strategy(data.name, 'status_updated', { 
        strategyId, 
        status, 
        phase 
      });
      
      return data;
    } catch (error) {
      logger.error(`Erreur mise à jour statut stratégie ${strategyId}:`, error);
      throw new APIError('Impossible de mettre à jour la stratégie', 500, 'STRATEGY_UPDATE_ERROR');
    }
  }

  async updateStrategyPerformance(strategyId, metrics) {
    try {
      const { data, error } = await this.supabase
        .from('strategies')
        .update({
          performance_metrics: metrics,
          updated_at: new Date().toISOString()
        })
        .eq('id', strategyId)
        .select()
        .single();

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error(`Erreur mise à jour performance stratégie ${strategyId}:`, error);
      throw new APIError('Impossible de mettre à jour la performance', 500, 'PERFORMANCE_UPDATE_ERROR');
    }
  }

  // ==========================================
  // OPÉRATIONS TRADES
  // ==========================================

  async createTrade(tradeData) {
    try {
      const { data, error } = await this.supabase
        .from('trades')
        .insert([{
          user_id: tradeData.userId,
          strategy_id: tradeData.strategyId,
          symbol: tradeData.symbol,
          side: tradeData.side,
          type: tradeData.type,
          quantity: tradeData.quantity,
          price: tradeData.price,
          status: 'pending',
          binance_order_id: tradeData.binanceOrderId,
          created_at: new Date().toISOString(),
          metadata: tradeData.metadata || {}
        }])
        .select()
        .single();

      if (error) throw error;
      
      logger.trade('created', tradeData.symbol, {
        tradeId: data.id,
        side: tradeData.side,
        quantity: tradeData.quantity,
        price: tradeData.price
      });
      
      return data;
    } catch (error) {
      logger.error('Erreur création trade:', error);
      throw new APIError('Impossible de créer le trade', 500, 'TRADE_CREATION_ERROR');
    }
  }

  async updateTradeStatus(tradeId, status, executedData = {}) {
    try {
      const updateData = {
        status,
        updated_at: new Date().toISOString(),
        ...executedData
      };

      const { data, error } = await this.supabase
        .from('trades')
        .update(updateData)
        .eq('id', tradeId)
        .select()
        .single();

      if (error) throw error;
      
      logger.trade('status_updated', data.symbol, {
        tradeId,
        status,
        ...executedData
      });
      
      return data;
    } catch (error) {
      logger.error(`Erreur mise à jour statut trade ${tradeId}:`, error);
      throw new APIError('Impossible de mettre à jour le trade', 500, 'TRADE_UPDATE_ERROR');
    }
  }

  async getActiveTradesByUser(userId) {
    try {
      const { data, error } = await this.supabase
        .from('trades')
        .select('*')
        .eq('user_id', userId)
        .in('status', ['pending', 'partial', 'open'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error(`Erreur récupération trades actifs utilisateur ${userId}:`, error);
      throw new APIError('Impossible de récupérer les trades actifs', 500, 'ACTIVE_TRADES_FETCH_ERROR');
    }
  }

  async getTradeHistory(userId, limit = 100, offset = 0) {
    try {
      const { data, error } = await this.supabase
        .from('trades')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error(`Erreur récupération historique trades utilisateur ${userId}:`, error);
      throw new APIError('Impossible de récupérer l\'historique', 500, 'TRADE_HISTORY_FETCH_ERROR');
    }
  }

  // ==========================================
  // OPÉRATIONS BACKTESTS
  // ==========================================

  async createBacktest(backtestData) {
    try {
      const { data, error } = await this.supabase
        .from('backtests')
        .insert([{
          strategy_id: backtestData.strategyId,
          user_id: backtestData.userId,
          start_date: backtestData.startDate,
          end_date: backtestData.endDate,
          initial_capital: backtestData.initialCapital,
          status: 'running',
          created_at: new Date().toISOString(),
          parameters: backtestData.parameters || {}
        }])
        .select()
        .single();

      if (error) throw error;
      
      logger.backtest('created', 'strategy', {
        backtestId: data.id,
        strategyId: backtestData.strategyId
      });
      
      return data;
    } catch (error) {
      logger.error('Erreur création backtest:', error);
      throw new APIError('Impossible de créer le backtest', 500, 'BACKTEST_CREATION_ERROR');
    }
  }

  async updateBacktestResults(backtestId, results) {
    try {
      const { data, error } = await this.supabase
        .from('backtests')
        .update({
          status: 'completed',
          results: results,
          completed_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', backtestId)
        .select()
        .single();

      if (error) throw error;
      
      logger.backtest('completed', 'strategy', {
        backtestId,
        finalCapital: results.finalCapital,
        totalTrades: results.totalTrades,
        winRate: results.winRate
      });
      
      return data;
    } catch (error) {
      logger.error(`Erreur mise à jour résultats backtest ${backtestId}:`, error);
      throw new APIError('Impossible de mettre à jour les résultats', 500, 'BACKTEST_UPDATE_ERROR');
    }
  }

  // ==========================================
  // OPÉRATIONS MARKET DATA
  // ==========================================

  async saveMarketData(marketData) {
    try {
      const { data, error } = await this.supabase
        .from('market_data')
        .insert(marketData.map(item => ({
          symbol: item.symbol,
          price: item.price,
          volume: item.volume,
          timestamp: item.timestamp,
          metadata: item.metadata || {}
        })));

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error('Erreur sauvegarde market data:', error);
      // Ne pas lever d'erreur critique pour les données de marché
      logger.warn('Market data non sauvegardée, continuation...');
    }
  }

  async getMarketDataHistory(symbol, startDate, endDate) {
    try {
      const { data, error } = await this.supabase
        .from('market_data')
        .select('*')
        .eq('symbol', symbol)
        .gte('timestamp', startDate)
        .lte('timestamp', endDate)
        .order('timestamp', { ascending: true });

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error(`Erreur récupération historique market data ${symbol}:`, error);
      throw new APIError('Impossible de récupérer les données historiques', 500, 'MARKET_DATA_FETCH_ERROR');
    }
  }

  // ==========================================
  // OPÉRATIONS LOGS
  // ==========================================

  async saveLogs(logs) {
    try {
      const { data, error } = await this.supabase
        .from('logs')
        .insert(logs.map(log => ({
          level: log.level,
          message: log.message,
          category: log.category,
          user_id: log.userId,
          metadata: log.metadata || {},
          timestamp: log.timestamp || new Date().toISOString()
        })));

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error('Erreur sauvegarde logs:', error);
      // Ne pas lever d'erreur critique pour les logs
    }
  }

  async getLogs(filters = {}, limit = 100, offset = 0) {
    try {
      let query = this.supabase
        .from('logs')
        .select('*')
        .order('timestamp', { ascending: false })
        .range(offset, offset + limit - 1);

      // Appliquer les filtres
      if (filters.level) {
        query = query.eq('level', filters.level);
      }
      if (filters.category) {
        query = query.eq('category', filters.category);
      }
      if (filters.userId) {
        query = query.eq('user_id', filters.userId);
      }
      if (filters.startDate) {
        query = query.gte('timestamp', filters.startDate);
      }
      if (filters.endDate) {
        query = query.lte('timestamp', filters.endDate);
      }

      const { data, error } = await query;

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error('Erreur récupération logs:', error);
      throw new APIError('Impossible de récupérer les logs', 500, 'LOGS_FETCH_ERROR');
    }
  }

  // ==========================================
  // UTILITAIRES ET HELPERS
  // ==========================================

  async getUserPermissions(userId) {
    try {
      const { data, error } = await this.supabase
        .from('user_permissions')
        .select('permission')
        .eq('user_id', userId);

      if (error) throw error;
      
      return data.map(row => row.permission);
    } catch (error) {
      logger.error(`Erreur récupération permissions utilisateur ${userId}:`, error);
      return [];
    }
  }

  async getResourceById(tableName, resourceId) {
    try {
      const { data, error } = await this.supabase
        .from(tableName)
        .select('*')
        .eq('id', resourceId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return null;
        }
        throw error;
      }

      return data;
    } catch (error) {
      logger.error(`Erreur récupération ressource ${resourceId} de ${tableName}:`, error);
      return null;
    }
  }

  async blacklistToken(token, expiresAt) {
    try {
      const { data, error } = await this.supabase
        .from('blacklisted_tokens')
        .insert([{
          token_hash: this.hashToken(token),
          expires_at: expiresAt.toISOString(),
          created_at: new Date().toISOString()
        }]);

      if (error) throw error;
      
      return data;
    } catch (error) {
      logger.error('Erreur blacklist token:', error);
      throw new APIError('Impossible de blacklister le token', 500, 'TOKEN_BLACKLIST_ERROR');
    }
  }

  async isTokenBlacklisted(token) {
    try {
      const { data, error } = await this.supabase
        .from('blacklisted_tokens')
        .select('id')
        .eq('token_hash', this.hashToken(token))
        .gt('expires_at', new Date().toISOString())
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return false;
        }
        throw error;
      }

      return !!data;
    } catch (error) {
      logger.error('Erreur vérification blacklist token:', error);
      return false;
    }
  }

  hashToken(token) {
    // Simple hash pour identifier les tokens sans les stocker en clair
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async incrementUserRateLimit(key, windowMs) {
    // Implémentation simplifiée - en production, utiliser Redis
    // Pour l'instant, on retourne toujours 1
    return 1;
  }

  async getSystemStats() {
    try {
      const [users, strategies, trades, activeTrades] = await Promise.all([
        this.supabase.from('users').select('count'),
        this.supabase.from('strategies').select('count'),
        this.supabase.from('trades').select('count'),
        this.supabase.from('trades').select('count').in('status', ['pending', 'partial', 'open'])
      ]);

      return {
        totalUsers: users.data?.length || 0,
        totalStrategies: strategies.data?.length || 0,
        totalTrades: trades.data?.length || 0,
        activeTrades: activeTrades.data?.length || 0,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      logger.error('Erreur récupération stats système:', error);
      throw new APIError('Impossible de récupérer les statistiques', 500, 'STATS_FETCH_ERROR');
    }
  }

  async close() {
    try {
      // Supabase client ne nécessite pas de fermeture explicite
      this.isInitialized = false;
      logger.info('✅ DatabaseService fermé');
    } catch (error) {
      logger.error('Erreur fermeture DatabaseService:', error);
    }
  }
}

export default DatabaseService;