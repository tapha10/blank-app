-- ===========================================
-- SCHÉMA SUPABASE CRYPTO TRADING PLATFORM
-- ===========================================

-- Extension pour UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Extension pour fonctions de date/temps
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ===========================================
-- TABLE USERS
-- ===========================================
CREATE TABLE users (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'user' CHECK (role IN ('user', 'admin', 'moderator')),
    plan VARCHAR(50) DEFAULT 'basic' CHECK (plan IN ('basic', 'pro', 'premium')),
    is_active BOOLEAN DEFAULT true,
    email_verified BOOLEAN DEFAULT false,
    
    -- Paramètres de trading
    trading_settings JSONB DEFAULT '{}',
    risk_settings JSONB DEFAULT '{
        "maxRiskPerTrade": 0.02,
        "dailyLossLimit": 0.03,
        "maxConcurrentTrades": 5
    }',
    
    -- Métadonnées
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_login TIMESTAMP WITH TIME ZONE,
    
    -- Statistiques utilisateur
    total_trades INTEGER DEFAULT 0,
    total_profit_loss DECIMAL(20, 8) DEFAULT 0,
    win_rate DECIMAL(5, 2) DEFAULT 0
);

-- Index pour les requêtes courantes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_active ON users(is_active);
CREATE INDEX idx_users_plan ON users(plan);

-- ===========================================
-- TABLE STRATEGIES
-- ===========================================
CREATE TABLE strategies (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    
    -- Informations de base
    name VARCHAR(255) NOT NULL,
    description TEXT,
    type VARCHAR(100) NOT NULL CHECK (type IN ('scalping', 'momentum', 'breakout', 'mean_reversion', 'arbitrage')),
    
    -- Configuration
    parameters JSONB NOT NULL DEFAULT '{}',
    symbols TEXT[] DEFAULT '{}', -- Paires de trading autorisées
    
    -- État et phase
    status VARCHAR(50) DEFAULT 'inactive' CHECK (status IN ('inactive', 'active', 'paused', 'error', 'deleted')),
    phase VARCHAR(50) DEFAULT 'backtest' CHECK (phase IN ('backtest', 'limited_test', 'live')),
    
    -- Métriques de performance
    performance_metrics JSONB DEFAULT '{}',
    
    -- Capital alloué
    allocated_capital DECIMAL(20, 8) DEFAULT 0,
    max_capital_ratio DECIMAL(5, 4) DEFAULT 0.01, -- % du capital total
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_executed TIMESTAMP WITH TIME ZONE,
    
    -- Contrôle qualité
    backtest_results JSONB DEFAULT '{}',
    is_approved BOOLEAN DEFAULT false,
    approval_date TIMESTAMP WITH TIME ZONE
);

-- Index pour les requêtes courantes
CREATE INDEX idx_strategies_user_id ON strategies(user_id);
CREATE INDEX idx_strategies_status ON strategies(status);
CREATE INDEX idx_strategies_phase ON strategies(phase);
CREATE INDEX idx_strategies_type ON strategies(type);

-- ===========================================
-- TABLE TRADES
-- ===========================================
CREATE TABLE trades (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    strategy_id UUID REFERENCES strategies(id) ON DELETE SET NULL,
    
    -- Informations de base du trade
    symbol VARCHAR(20) NOT NULL,
    side VARCHAR(10) NOT NULL CHECK (side IN ('BUY', 'SELL')),
    type VARCHAR(20) NOT NULL CHECK (type IN ('MARKET', 'LIMIT', 'STOP_LOSS', 'TAKE_PROFIT')),
    
    -- Quantités et prix
    quantity DECIMAL(20, 8) NOT NULL,
    price DECIMAL(20, 8),
    executed_quantity DECIMAL(20, 8) DEFAULT 0,
    executed_price DECIMAL(20, 8),
    
    -- État du trade
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'filled', 'cancelled', 'rejected', 'expired')),
    
    -- Identifiants externes
    binance_order_id BIGINT,
    binance_client_order_id VARCHAR(255),
    
    -- Métadonnées et contexte
    metadata JSONB DEFAULT '{}',
    market_conditions JSONB DEFAULT '{}',
    
    -- Calculs financiers
    commission DECIMAL(20, 8) DEFAULT 0,
    profit_loss DECIMAL(20, 8) DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    executed_at TIMESTAMP WITH TIME ZONE,
    
    -- Gestion des risques
    stop_loss DECIMAL(20, 8),
    take_profit DECIMAL(20, 8),
    risk_amount DECIMAL(20, 8)
);

-- Index pour les requêtes courantes
CREATE INDEX idx_trades_user_id ON trades(user_id);
CREATE INDEX idx_trades_strategy_id ON trades(strategy_id);
CREATE INDEX idx_trades_symbol ON trades(symbol);
CREATE INDEX idx_trades_status ON trades(status);
CREATE INDEX idx_trades_created_at ON trades(created_at);
CREATE INDEX idx_trades_binance_order_id ON trades(binance_order_id);

-- ===========================================
-- TABLE BACKTESTS
-- ===========================================
CREATE TABLE backtests (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    strategy_id UUID REFERENCES strategies(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    
    -- Paramètres du backtest
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    initial_capital DECIMAL(20, 8) NOT NULL,
    parameters JSONB DEFAULT '{}',
    
    -- État du backtest
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
    
    -- Résultats
    results JSONB DEFAULT '{}',
    
    -- Métriques calculées
    final_capital DECIMAL(20, 8),
    total_return DECIMAL(8, 4),
    total_trades INTEGER DEFAULT 0,
    winning_trades INTEGER DEFAULT 0,
    losing_trades INTEGER DEFAULT 0,
    win_rate DECIMAL(5, 2),
    profit_factor DECIMAL(8, 4),
    max_drawdown DECIMAL(8, 4),
    sharpe_ratio DECIMAL(8, 4),
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Index pour les requêtes courantes
CREATE INDEX idx_backtests_strategy_id ON backtests(strategy_id);
CREATE INDEX idx_backtests_user_id ON backtests(user_id);
CREATE INDEX idx_backtests_status ON backtests(status);

-- ===========================================
-- TABLE MARKET_DATA
-- ===========================================
CREATE TABLE market_data (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    symbol VARCHAR(20) NOT NULL,
    price DECIMAL(20, 8) NOT NULL,
    volume DECIMAL(20, 8),
    
    -- Données OHLC (optionnel)
    open DECIMAL(20, 8),
    high DECIMAL(20, 8),
    low DECIMAL(20, 8),
    close DECIMAL(20, 8),
    
    -- Métadonnées
    metadata JSONB DEFAULT '{}',
    
    -- Timestamp
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index pour les requêtes de série temporelle
CREATE INDEX idx_market_data_symbol_timestamp ON market_data(symbol, timestamp);
CREATE INDEX idx_market_data_timestamp ON market_data(timestamp);

-- Partitioning par mois pour les performances (optionnel)
-- CREATE TABLE market_data_y2024m01 PARTITION OF market_data 
-- FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');

-- ===========================================
-- TABLE LOGS
-- ===========================================
CREATE TABLE logs (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    level VARCHAR(20) NOT NULL CHECK (level IN ('error', 'warn', 'info', 'debug')),
    message TEXT NOT NULL,
    category VARCHAR(50),
    
    -- Contexte utilisateur
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Métadonnées
    metadata JSONB DEFAULT '{}',
    
    -- Timestamp
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index pour les requêtes de logs
CREATE INDEX idx_logs_level ON logs(level);
CREATE INDEX idx_logs_category ON logs(category);
CREATE INDEX idx_logs_timestamp ON logs(timestamp);
CREATE INDEX idx_logs_user_id ON logs(user_id);

-- ===========================================
-- TABLE USER_PERMISSIONS
-- ===========================================
CREATE TABLE user_permissions (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    permission VARCHAR(100) NOT NULL,
    granted_by UUID REFERENCES users(id),
    granted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(user_id, permission)
);

-- Index pour les permissions
CREATE INDEX idx_user_permissions_user_id ON user_permissions(user_id);
CREATE INDEX idx_user_permissions_permission ON user_permissions(permission);

-- ===========================================
-- TABLE BLACKLISTED_TOKENS
-- ===========================================
CREATE TABLE blacklisted_tokens (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index pour la vérification des tokens
CREATE INDEX idx_blacklisted_tokens_hash ON blacklisted_tokens(token_hash);
CREATE INDEX idx_blacklisted_tokens_expires ON blacklisted_tokens(expires_at);

-- ===========================================
-- TABLE AI_INSIGHTS
-- ===========================================
CREATE TABLE ai_insights (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    
    -- Source de l'insight
    source VARCHAR(50) NOT NULL CHECK (source IN ('technical', 'fundamental', 'sentiment', 'combined')),
    type VARCHAR(50) NOT NULL,
    
    -- Données de l'insight
    symbol VARCHAR(20),
    confidence DECIMAL(5, 4) CHECK (confidence >= 0 AND confidence <= 1),
    signal VARCHAR(20) CHECK (signal IN ('BUY', 'SELL', 'HOLD', 'STRONG_BUY', 'STRONG_SELL')),
    
    -- Contexte et données
    data JSONB NOT NULL DEFAULT '{}',
    reasoning TEXT,
    
    -- Validité
    valid_until TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    
    -- Suivi de performance
    actual_outcome VARCHAR(20),
    outcome_measured_at TIMESTAMP WITH TIME ZONE,
    accuracy_score DECIMAL(5, 4),
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index pour les insights IA
CREATE INDEX idx_ai_insights_symbol ON ai_insights(symbol);
CREATE INDEX idx_ai_insights_source ON ai_insights(source);
CREATE INDEX idx_ai_insights_active ON ai_insights(is_active);
CREATE INDEX idx_ai_insights_created_at ON ai_insights(created_at);

-- ===========================================
-- TABLE PORTFOLIO_SNAPSHOTS
-- ===========================================
CREATE TABLE portfolio_snapshots (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    
    -- Valeurs du portfolio
    total_value DECIMAL(20, 8) NOT NULL,
    usdt_balance DECIMAL(20, 8) DEFAULT 0,
    
    -- Répartition des actifs
    assets JSONB DEFAULT '{}', -- {symbol: {quantity, value, percentage}}
    
    -- Métriques de performance
    daily_pnl DECIMAL(20, 8) DEFAULT 0,
    daily_pnl_percentage DECIMAL(8, 4) DEFAULT 0,
    
    -- Timestamp
    snapshot_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(user_id, snapshot_date)
);

-- Index pour les snapshots
CREATE INDEX idx_portfolio_snapshots_user_date ON portfolio_snapshots(user_id, snapshot_date);

-- ===========================================
-- FONCTIONS ET TRIGGERS
-- ===========================================

-- Fonction pour mettre à jour automatiquement updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers pour updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_strategies_updated_at BEFORE UPDATE ON strategies FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_trades_updated_at BEFORE UPDATE ON trades FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_backtests_updated_at BEFORE UPDATE ON backtests FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Fonction pour calculer automatiquement le profit/loss des trades
CREATE OR REPLACE FUNCTION calculate_trade_pnl()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'filled' AND NEW.executed_price IS NOT NULL AND NEW.executed_quantity IS NOT NULL THEN
        -- Calcul simplifié du P&L
        -- En réalité, cela dépendrait du type de trade et des frais
        IF NEW.side = 'SELL' THEN
            NEW.profit_loss = (NEW.executed_price - COALESCE(OLD.price, NEW.price)) * NEW.executed_quantity;
        ELSE
            NEW.profit_loss = (NEW.price - NEW.executed_price) * NEW.executed_quantity;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger pour calcul automatique P&L
CREATE TRIGGER calculate_trade_pnl_trigger BEFORE UPDATE ON trades FOR EACH ROW EXECUTE FUNCTION calculate_trade_pnl();

-- ===========================================
-- VUES UTILES
-- ===========================================

-- Vue pour les statistiques utilisateur
CREATE VIEW user_stats AS
SELECT 
    u.id,
    u.email,
    u.plan,
    COUNT(DISTINCT s.id) as total_strategies,
    COUNT(DISTINCT t.id) as total_trades,
    COUNT(DISTINCT CASE WHEN t.status = 'filled' AND t.profit_loss > 0 THEN t.id END) as winning_trades,
    ROUND(
        (COUNT(DISTINCT CASE WHEN t.status = 'filled' AND t.profit_loss > 0 THEN t.id END)::DECIMAL / 
         NULLIF(COUNT(DISTINCT CASE WHEN t.status = 'filled' THEN t.id END), 0)) * 100, 2
    ) as win_rate,
    COALESCE(SUM(t.profit_loss), 0) as total_pnl,
    u.created_at
FROM users u
LEFT JOIN strategies s ON u.id = s.user_id AND s.status != 'deleted'
LEFT JOIN trades t ON u.id = t.user_id
GROUP BY u.id, u.email, u.plan, u.created_at;

-- Vue pour les performances des stratégies
CREATE VIEW strategy_performance AS
SELECT 
    s.id,
    s.name,
    s.type,
    s.status,
    s.phase,
    COUNT(t.id) as total_trades,
    COUNT(CASE WHEN t.status = 'filled' AND t.profit_loss > 0 THEN 1 END) as winning_trades,
    ROUND(
        (COUNT(CASE WHEN t.status = 'filled' AND t.profit_loss > 0 THEN 1 END)::DECIMAL / 
         NULLIF(COUNT(CASE WHEN t.status = 'filled' THEN 1 END), 0)) * 100, 2
    ) as win_rate,
    COALESCE(SUM(t.profit_loss), 0) as total_pnl,
    s.created_at,
    s.last_executed
FROM strategies s
LEFT JOIN trades t ON s.id = t.strategy_id
WHERE s.status != 'deleted'
GROUP BY s.id, s.name, s.type, s.status, s.phase, s.created_at, s.last_executed;

-- ===========================================
-- ROW LEVEL SECURITY (RLS)
-- ===========================================

-- Activer RLS sur les tables sensibles
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE backtests ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_snapshots ENABLE ROW LEVEL SECURITY;

-- Politiques pour les utilisateurs (peuvent voir leurs propres données)
CREATE POLICY "Users can view own data" ON users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own data" ON users FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can view own strategies" ON strategies FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own strategies" ON strategies FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own trades" ON trades FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own trades" ON trades FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own backtests" ON backtests FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own backtests" ON backtests FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own portfolio" ON portfolio_snapshots FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own portfolio" ON portfolio_snapshots FOR ALL USING (auth.uid() = user_id);

-- ===========================================
-- DONNÉES INITIALES
-- ===========================================

-- Insérer les permissions de base
INSERT INTO user_permissions (user_id, permission) VALUES
    -- Les permissions seront ajoutées dynamiquement
    ('00000000-0000-0000-0000-000000000000', 'trading.basic');

-- Nettoyer les tokens expirés automatiquement (à programmer avec pg_cron)
-- SELECT cron.schedule('cleanup-expired-tokens', '0 1 * * *', 'DELETE FROM blacklisted_tokens WHERE expires_at < NOW();');

-- ===========================================
-- COMMENTAIRES ET DOCUMENTATION
-- ===========================================

COMMENT ON TABLE users IS 'Table des utilisateurs de la plateforme de trading';
COMMENT ON TABLE strategies IS 'Stratégies de trading créées par les utilisateurs';
COMMENT ON TABLE trades IS 'Historique complet de tous les trades exécutés';
COMMENT ON TABLE backtests IS 'Résultats des backtests des stratégies';
COMMENT ON TABLE market_data IS 'Données de marché en temps réel et historiques';
COMMENT ON TABLE ai_insights IS 'Insights générés par l\'IA fondamentale et technique';
COMMENT ON TABLE portfolio_snapshots IS 'Snapshots quotidiens des portfolios utilisateur';

-- Fin du schéma