-- Table to store AI provider usage metrics
CREATE TABLE IF NOT EXISTS ai_provider_metrics (
    provider VARCHAR(50) PRIMARY KEY, -- 'custom', 'groq', 'cloudflare'
    request_count BIGINT DEFAULT 0,
    error_count BIGINT DEFAULT 0,
    total_response_time_ms BIGINT DEFAULT 0,
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Initialize metrics for the supported providers
INSERT INTO ai_provider_metrics (provider) 
VALUES ('custom'), ('groq'), ('cloudflare')
ON CONFLICT (provider) DO NOTHING;

-- Table to store global AI configuration
CREATE TABLE IF NOT EXISTS ai_config (
    config_key VARCHAR(50) PRIMARY KEY,
    config_value TEXT NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Initialize default configuration (matches runtime defaults in aiOrchestrator.js)
INSERT INTO ai_config (config_key, config_value) 
VALUES 
    ('default_provider', 'custom'),
    ('enabled_providers', 'custom,groq,cloudflare')
ON CONFLICT (config_key) DO NOTHING;