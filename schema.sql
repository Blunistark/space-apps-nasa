-- NASA Farm Game Database Schema
-- PostgreSQL/MySQL compatible

-- Players table
CREATE TABLE players (
    id SERIAL PRIMARY KEY,
    player_id VARCHAR(255) UNIQUE NOT NULL,
    player_name VARCHAR(100),
    farm_latitude DECIMAL(10, 8),
    farm_longitude DECIMAL(11, 8),
    farm_area_size DECIMAL(8, 2),
    player_level INTEGER DEFAULT 1,
    sustainability_score DECIMAL(5, 2) DEFAULT 100.00,
    total_decisions_made INTEGER DEFAULT 0,
    successful_harvests INTEGER DEFAULT 0,
    water_saved DECIMAL(10, 2) DEFAULT 0,
    co2_reduced DECIMAL(10, 2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Farm sessions table (simplified to match server.js implementation)
CREATE TABLE farm_sessions (
    id SERIAL PRIMARY KEY,
    session_id VARCHAR(255) UNIQUE NOT NULL,
    player_id VARCHAR(255),
    decision_type VARCHAR(50), -- 'irrigation', 'fertilization', 'planting', 'harvesting'
    nasa_data_used JSONB,
    outcome VARCHAR(255),
    sustainability_impact DECIMAL(5, 2),
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- NASA data cache table (for performance)
CREATE TABLE nasa_data_cache (
    id SERIAL PRIMARY KEY,
    data_type VARCHAR(50), -- 'ndvi', 'soil_moisture', 'precipitation'
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    data_content JSONB,
    fetch_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP
);

-- Game analytics table
CREATE TABLE game_analytics (
    id SERIAL PRIMARY KEY,
    player_id VARCHAR(255) REFERENCES players(player_id),
    event_type VARCHAR(100),
    event_data JSONB,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Educational progress table
CREATE TABLE educational_progress (
    id SERIAL PRIMARY KEY,
    player_id VARCHAR(255) REFERENCES players(player_id),
    concept_name VARCHAR(100),
    completion_status VARCHAR(20) DEFAULT 'started',
    completion_date TIMESTAMP,
    quiz_score DECIMAL(5, 2)
);

-- Indexes for performance
CREATE INDEX idx_players_player_id ON players(player_id);
CREATE INDEX idx_farm_sessions_player_id ON farm_sessions(player_id);
CREATE INDEX idx_farm_sessions_session_id ON farm_sessions(session_id);
CREATE INDEX idx_nasa_cache_location ON nasa_data_cache(latitude, longitude, data_type);
CREATE INDEX idx_analytics_player_timestamp ON game_analytics(player_id, timestamp);

-- Sample data for testing
INSERT INTO players (player_id, player_name, farm_latitude, farm_longitude, farm_area_size) 
VALUES ('player_test_001', 'Test Farmer', 40.7128, -74.0060, 5.0);