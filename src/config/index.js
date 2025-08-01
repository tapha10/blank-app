import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const config = {
  // Configuration principale
  app: {
    name: process.env.NEXT_PUBLIC_APP_NAME || 'Crypto Trading Platform',
    env: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT) || 3000,
    apiVersion: process.env.API_VERSION || 'v1'
  },

  // Configuration Binance
  binance: {
    apiKey: process.env.BINANCE_API_KEY,
    secretKey: process.env.BINANCE_SECRET_KEY,
    testnet: process.env.BINANCE_TESTNET === 'true',
    sandboxUrl: process.env.BINANCE_SANDBOX_URL || 'https://testnet.binance.vision',
    websocketUrl: process.env.BINANCE_WEBSOCKET_URL || 'wss://testnet.binance.vision/ws',
    options: {
      reconnect: true,
      keepAlive: true,
      verbose: process.env.NODE_ENV === 'development'
    }
  },

  // Configuration Supabase
  supabase: {
    url: process.env.SUPABASE_URL,
    anonKey: process.env.SUPABASE_ANON_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY
  },

  // Configuration Redis
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB) || 0,
    options: {
      retryDelayOnFailover: 100,
      enableReadyCheck: false,
      maxRetriesPerRequest: null
    }
  },

  // Configuration JWT & Security
  security: {
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS) || 12,
    rateLimitRequests: parseInt(process.env.REQUEST_RATE_LIMIT) || 100,
    rateLimitWindow: parseInt(process.env.REQUEST_WINDOW_MS) || 60000
  },

  // APIs externes pour IA fondamentale
  externalApis: {
    cryptoPanic: {
      apiKey: process.env.CRYPTOPANIC_API_KEY,
      baseUrl: 'https://cryptopanic.com/api/v1'
    },
    lunarCrush: {
      apiKey: process.env.LUNARCRUSH_API_KEY,
      baseUrl: 'https://api.lunarcrush.com/v2'
    },
    santiment: {
      apiKey: process.env.SANTIMENT_API_KEY,
      baseUrl: 'https://api.santiment.net/graphql'
    },
    coinGecko: {
      apiKey: process.env.COINGECKO_API_KEY,
      baseUrl: 'https://api.coingecko.com/api/v3'
    },
    newsApi: {
      apiKey: process.env.NEWS_API_KEY,
      baseUrl: 'https://newsapi.org/v2'
    }
  },

  // Configuration Machine Learning
  mlEngine: {
    url: process.env.ML_ENGINE_URL || 'http://localhost:8001',
    apiKey: process.env.ML_ENGINE_API_KEY,
    pythonPath: process.env.PYTHON_PATH || '/usr/bin/python3',
    timeout: 30000
  },

  // Configuration Trading
  trading: {
    defaultCapital: parseFloat(process.env.DEFAULT_CAPITAL) || 1000,
    maxRiskPerTrade: parseFloat(process.env.MAX_RISK_PER_TRADE) || 0.02,
    dailyLossLimit: parseFloat(process.env.DAILY_LOSS_LIMIT) || 0.03,
    minLiquidityThreshold: parseFloat(process.env.MIN_LIQUIDITY_THRESHOLD) || 100000,
    
    // Phases de trading
    backtestDays: parseInt(process.env.BACKTEST_DAYS) || 30,
    limitedTestCapitalRatio: parseFloat(process.env.LIMITED_TEST_CAPITAL_RATIO) || 0.01,
    liveMaxCapitalRatio: parseFloat(process.env.LIVE_MAX_CAPITAL_RATIO) || 0.05,
    
    // Conversions automatiques
    autoConvertToStablecoin: process.env.AUTO_CONVERT_TO_STABLECOIN === 'true',
    preferredStablecoin: process.env.PREFERRED_STABLECOIN || 'USDT',
    profitConversionThreshold: parseFloat(process.env.PROFIT_CONVERSION_THRESHOLD) || 10,
    
    // Limites de performance
    maxConcurrentTrades: parseInt(process.env.MAX_CONCURRENT_TRADES) || 10,
    websocketReconnectDelay: parseInt(process.env.WEBSOCKET_RECONNECT_DELAY) || 5000
  },

  // Configuration Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    filePath: process.env.LOG_FILE_PATH || './logs/app.log',
    maxSize: process.env.LOG_MAX_SIZE || '10m',
    maxFiles: parseInt(process.env.LOG_MAX_FILES) || 5,
    format: 'combined'
  },

  // Configuration Alertes
  alerts: {
    slack: {
      webhookUrl: process.env.SLACK_WEBHOOK_URL
    },
    telegram: {
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      chatId: process.env.TELEGRAM_CHAT_ID
    }
  },

  // Configuration Frontend
  frontend: {
    apiUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000',
    wsUrl: process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3000'
  }
};

// Validation des configurations critiques
const validateConfig = () => {
  const requiredFields = [
    'binance.apiKey',
    'binance.secretKey',
    'supabase.url',
    'supabase.anonKey',
    'security.jwtSecret'
  ];

  const missing = requiredFields.filter(field => {
    const keys = field.split('.');
    let value = config;
    for (const key of keys) {
      value = value?.[key];
    }
    return !value;
  });

  if (missing.length > 0 && config.app.env === 'production') {
    throw new Error(`Configuration manquante: ${missing.join(', ')}`);
  }

  return true;
};

// Valider la configuration au démarrage
validateConfig();

export default config;