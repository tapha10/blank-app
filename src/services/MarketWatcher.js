import WebSocket from 'ws';
import { Binance } from 'binance';
import EventEmitter from 'events';
import config from '../config/index.js';
import logger from '../utils/logger.js';
import { ExternalAPIError } from '../middleware/errorHandler.js';

export class MarketWatcher extends EventEmitter {
  constructor(socketIO) {
    super();
    this.socketIO = socketIO;
    this.binanceWS = null;
    this.binanceREST = null;
    this.subscribedSymbols = new Set();
    this.marketData = new Map();
    this.orderBooks = new Map();
    this.reconnectCount = 0;
    this.maxReconnectAttempts = 10;
    this.reconnectDelay = config.trading.websocketReconnectDelay;
    this.isRunning = false;
    this.lastHeartbeat = Date.now();
    this.heartbeatInterval = null;
    this.watchedPairs = [];
    this.liquidityThreshold = config.trading.minLiquidityThreshold;
    
    // Métriques de performance
    this.metrics = {
      messagesReceived: 0,
      messagesPerSecond: 0,
      lastMessageTime: 0,
      latency: 0,
      reconnections: 0
    };
  }

  async initialize() {
    try {
      logger.info('🔄 Initialisation Market Watcher...');

      // Initialiser l'API REST Binance
      this.binanceREST = new Binance({
        apiKey: config.binance.apiKey,
        apiSecret: config.binance.secretKey,
        sandbox: config.binance.testnet,
        verbose: config.app.env === 'development'
      });

      // Tester la connexion REST
      await this.testConnection();

      // Obtenir les paires liquides
      await this.loadLiquidPairs();

      logger.info('✅ Market Watcher initialisé');
    } catch (error) {
      logger.error('❌ Erreur initialisation Market Watcher:', error);
      throw new ExternalAPIError('Binance', 'Impossible d\'initialiser la connexion', error);
    }
  }

  async testConnection() {
    try {
      const serverTime = await this.binanceREST.time();
      const exchangeInfo = await this.binanceREST.exchangeInfo();
      
      logger.info(`📡 Connexion Binance établie - Serveur: ${new Date(serverTime.serverTime).toISOString()}`);
      logger.info(`📊 ${exchangeInfo.symbols.length} paires de trading disponibles`);
      
      return true;
    } catch (error) {
      logger.error('❌ Test de connexion Binance échoué:', error);
      throw error;
    }
  }

  async loadLiquidPairs() {
    try {
      // Obtenir les statistiques 24h pour identifier les paires liquides
      const ticker24h = await this.binanceREST.ticker24hr();
      
      // Filtrer les paires liquides basées sur le volume et les critères
      this.watchedPairs = ticker24h
        .filter(ticker => {
          const volume = parseFloat(ticker.quoteVolume);
          const priceChange = Math.abs(parseFloat(ticker.priceChangePercent));
          
          // Critères de liquidité
          return volume >= this.liquidityThreshold && 
                 priceChange >= 0.5 && // Au moins 0.5% de mouvement
                 ticker.symbol.endsWith('USDT') && // Seulement les paires USDT
                 !ticker.symbol.includes('DOWN') && // Exclure les tokens leverage
                 !ticker.symbol.includes('UP') &&
                 !ticker.symbol.includes('BULL') &&
                 !ticker.symbol.includes('BEAR');
        })
        .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
        .slice(0, 50) // Top 50 paires liquides
        .map(ticker => ticker.symbol);

      logger.info(`📈 ${this.watchedPairs.length} paires liquides identifiées:`, this.watchedPairs.slice(0, 10));
      
      // Émettre la liste des paires surveillées
      this.emit('liquidPairsUpdated', this.watchedPairs);
      
    } catch (error) {
      logger.error('❌ Erreur chargement paires liquides:', error);
      throw error;
    }
  }

  startWatching() {
    if (this.isRunning) {
      logger.warn('⚠️ Market Watcher déjà en cours d\'exécution');
      return;
    }

    this.isRunning = true;
    logger.info('🚀 Démarrage Market Watcher...');

    // Démarrer les connexions WebSocket
    this.connectMultipleStreams();
    
    // Démarrer le heartbeat
    this.startHeartbeat();
    
    // Programmer la mise à jour des paires liquides
    this.scheduleUpdates();
  }

  connectMultipleStreams() {
    try {
      // Créer les streams pour différents types de données
      const streams = this.createStreamUrls();
      
      streams.forEach((streamUrl, index) => {
        setTimeout(() => {
          this.connectWebSocket(streamUrl, `stream_${index}`);
        }, index * 100); // Décaler les connexions pour éviter la surcharge
      });

    } catch (error) {
      logger.error('❌ Erreur connexion streams:', error);
      this.handleReconnection();
    }
  }

  createStreamUrls() {
    const baseUrl = config.binance.websocketUrl;
    const streams = [];

    // Stream 1: Ticker data pour toutes les paires surveillées
    const tickerStreams = this.watchedPairs
      .slice(0, 25) // Première moitié
      .map(pair => `${pair.toLowerCase()}@ticker`)
      .join('/');
    
    if (tickerStreams) {
      streams.push(`${baseUrl}/${tickerStreams}`);
    }

    // Stream 2: Deuxième moitié des paires
    const tickerStreams2 = this.watchedPairs
      .slice(25, 50)
      .map(pair => `${pair.toLowerCase()}@ticker`)
      .join('/');
    
    if (tickerStreams2) {
      streams.push(`${baseUrl}/${tickerStreams2}`);
    }

    // Stream 3: Order book depth pour les top 10 paires
    const depthStreams = this.watchedPairs
      .slice(0, 10)
      .map(pair => `${pair.toLowerCase()}@depth20@100ms`)
      .join('/');
    
    if (depthStreams) {
      streams.push(`${baseUrl}/${depthStreams}`);
    }

    // Stream 4: Trades pour les top 5 paires (scalping)
    const tradeStreams = this.watchedPairs
      .slice(0, 5)
      .map(pair => `${pair.toLowerCase()}@trade`)
      .join('/');
    
    if (tradeStreams) {
      streams.push(`${baseUrl}/${tradeStreams}`);
    }

    return streams;
  }

  connectWebSocket(streamUrl, streamId) {
    logger.info(`🔌 Connexion WebSocket ${streamId}: ${streamUrl}`);

    const ws = new WebSocket(streamUrl);
    
    ws.on('open', () => {
      logger.info(`✅ WebSocket ${streamId} connecté`);
      this.reconnectCount = 0;
      this.lastHeartbeat = Date.now();
    });

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data);
        this.handleMessage(message, streamId);
        
        // Mettre à jour les métriques
        this.updateMetrics();
        
      } catch (error) {
        logger.error(`❌ Erreur parsing message WebSocket ${streamId}:`, error);
      }
    });

    ws.on('error', (error) => {
      logger.error(`❌ Erreur WebSocket ${streamId}:`, error);
    });

    ws.on('close', (code, reason) => {
      logger.warn(`🔌 WebSocket ${streamId} fermé: ${code} ${reason}`);
      
      if (this.isRunning) {
        setTimeout(() => {
          this.handleReconnection(streamUrl, streamId);
        }, this.reconnectDelay);
      }
    });

    // Stocker la référence WebSocket
    if (!this.binanceWS) {
      this.binanceWS = new Map();
    }
    this.binanceWS.set(streamId, ws);
  }

  handleMessage(message, streamId) {
    const now = Date.now();
    this.lastHeartbeat = now;

    // Traiter selon le type de stream
    if (message.stream) {
      const [symbol, dataType] = message.stream.split('@');
      const data = message.data;
      
      switch (dataType) {
        case 'ticker':
          this.handleTickerData(symbol, data);
          break;
        case 'depth20':
          this.handleDepthData(symbol, data);
          break;
        case 'trade':
          this.handleTradeData(symbol, data);
          break;
        default:
          logger.debug(`Type de données non géré: ${dataType}`);
      }
    } else if (message.e) {
      // Message direct (pas de stream combiné)
      this.handleDirectMessage(message);
    }
  }

  handleTickerData(symbol, data) {
    const symbolUpper = symbol.toUpperCase();
    
    const tickerData = {
      symbol: symbolUpper,
      price: parseFloat(data.c),
      priceChange: parseFloat(data.P),
      volume: parseFloat(data.v),
      quoteVolume: parseFloat(data.q),
      high: parseFloat(data.h),
      low: parseFloat(data.l),
      open: parseFloat(data.o),
      timestamp: Date.now(),
      lastUpdate: parseInt(data.E)
    };

    // Stocker les données
    this.marketData.set(symbolUpper, tickerData);

    // Émettre l'événement
    this.emit('tickerUpdate', tickerData);

    // Envoyer via WebSocket aux clients connectés
    this.socketIO.to('market-data').emit('ticker', tickerData);

    // Vérifier les opportunités de trading
    this.checkTradingOpportunities(tickerData);
  }

  handleDepthData(symbol, data) {
    const symbolUpper = symbol.toUpperCase();
    
    const orderBookData = {
      symbol: symbolUpper,
      bids: data.bids.map(([price, quantity]) => ({
        price: parseFloat(price),
        quantity: parseFloat(quantity)
      })),
      asks: data.asks.map(([price, quantity]) => ({
        price: parseFloat(price),
        quantity: parseFloat(quantity)
      })),
      timestamp: Date.now(),
      lastUpdateId: data.lastUpdateId
    };

    // Stocker l'order book
    this.orderBooks.set(symbolUpper, orderBookData);

    // Émettre l'événement
    this.emit('orderBookUpdate', orderBookData);

    // Envoyer aux clients intéressés
    this.socketIO.to(`market-${symbolUpper}`).emit('orderBook', orderBookData);

    // Analyser la liquidité
    this.analyzeLiquidity(orderBookData);
  }

  handleTradeData(symbol, data) {
    const symbolUpper = symbol.toUpperCase();
    
    const tradeData = {
      symbol: symbolUpper,
      price: parseFloat(data.p),
      quantity: parseFloat(data.q),
      time: parseInt(data.T),
      isBuyerMaker: data.m,
      tradeId: data.t,
      timestamp: Date.now()
    };

    // Émettre l'événement
    this.emit('tradeUpdate', tradeData);

    // Envoyer aux clients en temps réel
    this.socketIO.to(`market-${symbolUpper}`).emit('trade', tradeData);

    // Analyser le momentum
    this.analyzeMomentum(tradeData);
  }

  handleDirectMessage(message) {
    // Gérer les messages directs (pas de stream combiné)
    logger.debug('Message direct reçu:', message.e);
  }

  checkTradingOpportunities(tickerData) {
    // Vérifications simples pour opportunités de scalping
    const priceChange = Math.abs(tickerData.priceChange);
    
    if (priceChange >= 2) { // Mouvement de 2%+
      logger.market(`Opportunité détectée: ${tickerData.symbol} ${tickerData.priceChange > 0 ? '📈' : '📉'} ${tickerData.priceChange.toFixed(2)}%`);
      
      this.emit('tradingOpportunity', {
        type: 'momentum',
        symbol: tickerData.symbol,
        priceChange: tickerData.priceChange,
        volume: tickerData.volume,
        price: tickerData.price,
        timestamp: tickerData.timestamp
      });
    }
  }

  analyzeLiquidity(orderBookData) {
    const { bids, asks } = orderBookData;
    
    // Calculer le spread
    const bestBid = bids[0]?.price || 0;
    const bestAsk = asks[0]?.price || 0;
    const spread = ((bestAsk - bestBid) / bestBid * 100).toFixed(4);
    
    // Calculer la profondeur du marché
    const bidDepth = bids.slice(0, 10).reduce((sum, bid) => sum + bid.quantity, 0);
    const askDepth = asks.slice(0, 10).reduce((sum, ask) => sum + ask.quantity, 0);
    
    const liquidityData = {
      symbol: orderBookData.symbol,
      spread: parseFloat(spread),
      bidDepth,
      askDepth,
      imbalance: ((bidDepth - askDepth) / (bidDepth + askDepth) * 100).toFixed(2)
    };

    this.emit('liquidityUpdate', liquidityData);
  }

  analyzeMomentum(tradeData) {
    // Analyse simple du momentum basée sur les trades récents
    // Cette logique sera étendue par le Strategy Engine
    
    if (!this.recentTrades) {
      this.recentTrades = new Map();
    }

    const symbol = tradeData.symbol;
    if (!this.recentTrades.has(symbol)) {
      this.recentTrades.set(symbol, []);
    }

    const trades = this.recentTrades.get(symbol);
    trades.push(tradeData);

    // Garder seulement les 20 derniers trades
    if (trades.length > 20) {
      trades.shift();
    }

    // Analyser la direction du momentum
    const buyTrades = trades.filter(t => !t.isBuyerMaker).length;
    const sellTrades = trades.length - buyTrades;
    
    if (trades.length >= 10) {
      const momentum = ((buyTrades - sellTrades) / trades.length * 100).toFixed(1);
      
      if (Math.abs(momentum) > 30) { // Momentum fort
        this.emit('momentumDetected', {
          symbol,
          momentum: parseFloat(momentum),
          direction: momentum > 0 ? 'bullish' : 'bearish',
          strength: Math.abs(momentum) > 50 ? 'strong' : 'moderate'
        });
      }
    }
  }

  handleReconnection(streamUrl = null, streamId = null) {
    if (this.reconnectCount >= this.maxReconnectAttempts) {
      logger.error('❌ Nombre maximum de tentatives de reconnexion atteint');
      this.emit('connectionFailed');
      return;
    }

    this.reconnectCount++;
    this.metrics.reconnections++;
    
    logger.info(`🔄 Tentative de reconnexion ${this.reconnectCount}/${this.maxReconnectAttempts} pour ${streamId || 'all streams'}`);

    setTimeout(() => {
      if (streamUrl && streamId) {
        this.connectWebSocket(streamUrl, streamId);
      } else {
        this.connectMultipleStreams();
      }
    }, this.reconnectDelay * this.reconnectCount);
  }

  startHeartbeat() {
    this.heartbeatInterval = setInterval(() => {
      const timeSinceLastMessage = Date.now() - this.lastHeartbeat;
      
      if (timeSinceLastMessage > 30000) { // 30 secondes sans message
        logger.warn('⚠️ Aucun message reçu depuis 30 secondes, vérification de la connexion...');
        
        if (timeSinceLastMessage > 60000) { // 1 minute
          logger.error('❌ Connexion probablement perdue, reconnexion...');
          this.handleReconnection();
        }
      }
    }, 10000); // Vérifier toutes les 10 secondes
  }

  scheduleUpdates() {
    // Mettre à jour les paires liquides toutes les heures
    setInterval(async () => {
      try {
        await this.loadLiquidPairs();
        logger.info('🔄 Paires liquides mises à jour');
      } catch (error) {
        logger.error('❌ Erreur mise à jour paires liquides:', error);
      }
    }, 3600000); // 1 heure

    // Nettoyer les données anciennes toutes les 5 minutes
    setInterval(() => {
      this.cleanupOldData();
    }, 300000); // 5 minutes
  }

  cleanupOldData() {
    const now = Date.now();
    const maxAge = 300000; // 5 minutes

    // Nettoyer les données de marché anciennes
    for (const [symbol, data] of this.marketData.entries()) {
      if (now - data.timestamp > maxAge) {
        this.marketData.delete(symbol);
      }
    }

    // Nettoyer les order books anciens
    for (const [symbol, data] of this.orderBooks.entries()) {
      if (now - data.timestamp > maxAge) {
        this.orderBooks.delete(symbol);
      }
    }

    logger.debug('🧹 Nettoyage données anciennes effectué');
  }

  updateMetrics() {
    this.metrics.messagesReceived++;
    this.metrics.lastMessageTime = Date.now();
    
    // Calculer les messages par seconde (moyenne sur 1 minute)
    if (!this.metricsInterval) {
      this.metricsInterval = setInterval(() => {
        this.metrics.messagesPerSecond = this.metrics.messagesReceived / 60;
        this.metrics.messagesReceived = 0;
        
        // Émettre les métriques
        this.emit('metricsUpdate', this.metrics);
      }, 60000);
    }
  }

  // Méthodes publiques pour obtenir des données
  getMarketData(symbol = null) {
    if (symbol) {
      return this.marketData.get(symbol.toUpperCase());
    }
    return Object.fromEntries(this.marketData);
  }

  getOrderBook(symbol) {
    return this.orderBooks.get(symbol.toUpperCase());
  }

  getWatchedPairs() {
    return [...this.watchedPairs];
  }

  getMetrics() {
    return { ...this.metrics };
  }

  // Souscrire à des paires spécifiques
  subscribeToPair(symbol) {
    const symbolUpper = symbol.toUpperCase();
    if (!this.subscribedSymbols.has(symbolUpper)) {
      this.subscribedSymbols.add(symbolUpper);
      logger.info(`📡 Abonnement à ${symbolUpper}`);
      
      // Si le système est en cours d'exécution, ajouter dynamiquement
      if (this.isRunning) {
        this.addSymbolToStreams(symbolUpper);
      }
    }
  }

  unsubscribeFromPair(symbol) {
    const symbolUpper = symbol.toUpperCase();
    if (this.subscribedSymbols.has(symbolUpper)) {
      this.subscribedSymbols.delete(symbolUpper);
      this.marketData.delete(symbolUpper);
      this.orderBooks.delete(symbolUpper);
      logger.info(`❌ Désabonnement de ${symbolUpper}`);
    }
  }

  addSymbolToStreams(symbol) {
    // Logique pour ajouter dynamiquement un symbole aux streams
    // Implementation simplifiée - en production, on pourrait gérer des connexions dynamiques
    logger.info(`Ajout dynamique de ${symbol} aux streams (redémarrage recommandé)`);
  }

  async stop() {
    logger.info('🛑 Arrêt Market Watcher...');
    this.isRunning = false;

    // Fermer les WebSockets
    if (this.binanceWS) {
      for (const [streamId, ws] of this.binanceWS.entries()) {
        logger.info(`🔌 Fermeture WebSocket ${streamId}`);
        ws.close();
      }
    }

    // Arrêter les intervalles
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    if (this.metricsInterval) {
      clearInterval(this.metricsInterval);
    }

    logger.info('✅ Market Watcher arrêté');
  }
}

export default MarketWatcher;