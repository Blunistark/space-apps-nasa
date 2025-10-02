const express = require('express');
const cors = require('cors');
const axios = require('axios');
const { Pool } = require('pg');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// NASA API Configuration
const NASA_API_KEY = process.env.NASA_API_KEY || 'qPbWDpQ4OGfPft3qHJCVTr2VE4HfUicl7xRIbiIL';
const NASA_BASE_URL = 'https://api.nasa.gov';

// PostgreSQL Connection Pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://nasa_admin:nasa_password@localhost:5432/nasa_farm_game',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Test database connection
pool.on('connect', () => {
  console.log('🗄️  Database: Connected to PostgreSQL');
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
  process.exit(-1);
});

// Routes

// Health check
app.get('/api/health', async (req, res) => {
  let dbStatus = 'disconnected';
  try {
    await pool.query('SELECT NOW()');
    dbStatus = 'connected';
  } catch (err) {
    dbStatus = 'disconnected';
  }
  
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    services: {
      database: dbStatus,
      nasa_api: 'available'
    }
  });
});

// NASA Data Routes

// Get MODIS NDVI data (simulated for development)
app.get('/api/nasa/ndvi', async (req, res) => {
  try {
    const { lat, lon } = req.query;

    if (!lat || !lon) {
      return res.status(400).json({ error: 'Latitude and longitude are required' });
    }

    // For development, we simulate NASA MODIS data
    // In production, replace with actual NASA API calls
    const ndviData = await fetchNDVIData(parseFloat(lat), parseFloat(lon));

    res.json(ndviData);
  } catch (error) {
    console.error('NDVI data error:', error);
    res.status(500).json({ error: 'Failed to fetch NDVI data' });
  }
});

// Get SMAP soil moisture data (simulated)
app.get('/api/nasa/soil-moisture', async (req, res) => {
  try {
    const { lat, lon } = req.query;

    if (!lat || !lon) {
      return res.status(400).json({ error: 'Latitude and longitude are required' });
    }

    const soilMoistureData = await fetchSoilMoistureData(parseFloat(lat), parseFloat(lon));

    res.json(soilMoistureData);
  } catch (error) {
    console.error('Soil moisture data error:', error);
    res.status(500).json({ error: 'Failed to fetch soil moisture data' });
  }
});

// Get precipitation forecast
app.get('/api/nasa/precipitation', async (req, res) => {
  try {
    const { lat, lon } = req.query;

    const precipitationData = await fetchPrecipitationData(parseFloat(lat), parseFloat(lon));

    res.json(precipitationData);
  } catch (error) {
    console.error('Precipitation data error:', error);
    res.status(500).json({ error: 'Failed to fetch precipitation data' });
  }
});

// Player Data Routes

// Save player data
app.post('/api/player/save', async (req, res) => {
  try {
    const playerData = req.body;
    const playerId = playerData.playerId || generatePlayerId();

    const query = `
      INSERT INTO players (
        player_id, player_name, farm_latitude, farm_longitude, farm_area_size,
        player_level, sustainability_score, total_decisions_made, 
        successful_harvests, water_saved, co2_reduced, last_updated
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
      ON CONFLICT (player_id) 
      DO UPDATE SET
        player_name = EXCLUDED.player_name,
        farm_latitude = EXCLUDED.farm_latitude,
        farm_longitude = EXCLUDED.farm_longitude,
        farm_area_size = EXCLUDED.farm_area_size,
        player_level = EXCLUDED.player_level,
        sustainability_score = EXCLUDED.sustainability_score,
        total_decisions_made = EXCLUDED.total_decisions_made,
        successful_harvests = EXCLUDED.successful_harvests,
        water_saved = EXCLUDED.water_saved,
        co2_reduced = EXCLUDED.co2_reduced,
        last_updated = NOW()
      RETURNING *;
    `;

    const values = [
      playerId,
      playerData.playerName || null,
      playerData.farmLatitude || null,
      playerData.farmLongitude || null,
      playerData.farmAreaSize || null,
      playerData.playerLevel || 1,
      playerData.sustainabilityScore || 100,
      playerData.totalDecisionsMade || 0,
      playerData.successfulHarvests || 0,
      playerData.waterSaved || 0,
      playerData.co2Reduced || 0
    ];

    await pool.query(query, values);

    res.json({ 
      success: true, 
      playerId: playerId,
      message: 'Player data saved successfully' 
    });
  } catch (error) {
    console.error('Save player data error:', error);
    res.status(500).json({ error: 'Failed to save player data' });
  }
});

// Load player data
app.get('/api/player/:playerId', async (req, res) => {
  try {
    const { playerId } = req.params;

    const result = await pool.query(
      'SELECT * FROM players WHERE player_id = $1',
      [playerId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Load player data error:', error);
    res.status(500).json({ error: 'Failed to load player data' });
  }
});

// Save farm session decision
app.post('/api/farm/decision', async (req, res) => {
  try {
    const { playerId, sessionId, decision, nasaDataUsed, outcome } = req.body;

    const query = `
      INSERT INTO farm_sessions (
        session_id, player_id, decision_type, nasa_data_used, 
        outcome, sustainability_impact, timestamp
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
      RETURNING *;
    `;

    const values = [
      sessionId || generatePlayerId(),
      playerId,
      decision.type,
      JSON.stringify(nasaDataUsed),
      outcome,
      decision.sustainabilityImpact || 0
    ];

    await pool.query(query, values);

    res.json({ success: true, message: 'Decision recorded' });
  } catch (error) {
    console.error('Decision save error:', error);
    res.status(500).json({ error: 'Failed to save decision' });
  }
});

// Helper Functions

async function fetchNDVIData(latitude, longitude) {
  // Simulate realistic NDVI data based on location and season
  const currentMonth = new Date().getMonth() + 1;
  const baseNDVI = getSeasonalNDVI(latitude, currentMonth);

  // Add some realistic variation
  const variation = (Math.random() - 0.5) * 0.2;
  const ndviValue = Math.max(0, Math.min(1, baseNDVI + variation));

  // Generate time series for the past year
  const timeSeries = [];
  for (let i = 0; i < 24; i++) { // 24 months of 16-day composites
    const seasonalValue = getSeasonalNDVI(latitude, (currentMonth - i + 12) % 12 + 1);
    const noise = (Math.random() - 0.5) * 0.1;
    timeSeries.unshift(Math.max(0, Math.min(1, seasonalValue + noise)));
  }

  let cropHealthStatus, recommendation;

  if (ndviValue > 0.7) {
    cropHealthStatus = 'Excellent';
    recommendation = 'Crops are very healthy. Continue current management practices.';
  } else if (ndviValue > 0.5) {
    cropHealthStatus = 'Good';
    recommendation = 'Healthy crop growth detected. Monitor for any changes.';
  } else if (ndviValue > 0.3) {
    cropHealthStatus = 'Fair';
    recommendation = 'Moderate vegetation health. Consider fertilization or irrigation.';
  } else {
    cropHealthStatus = 'Poor';
    recommendation = 'Low vegetation index detected. Immediate attention needed.';
  }

  return {
    ndviValue: Math.round(ndviValue * 100) / 100,
    date: new Date().toISOString(),
    timeSeries: timeSeries,
    cropHealthStatus: cropHealthStatus,
    recommendation: recommendation
  };
}

async function fetchSoilMoistureData(latitude, longitude) {
  // Simulate SMAP soil moisture data
  const baseMoisture = 0.3 + (Math.abs(latitude) < 30 ? 0.2 : 0) + (Math.random() * 0.3);
  const moisturePercentage = Math.max(0.1, Math.min(0.9, baseMoisture));

  // Generate 7-day forecast
  const forecast = [];
  for (let i = 0; i < 7; i++) {
    const dailyVariation = (Math.random() - 0.5) * 0.1;
    forecast.push(Math.max(0.1, Math.min(0.9, moisturePercentage + dailyVariation)));
  }

  let irrigationRecommendation, alertLevel;

  if (moisturePercentage > 0.6) {
    irrigationRecommendation = 'Adequate soil moisture. No irrigation needed.';
    alertLevel = 'green';
  } else if (moisturePercentage > 0.4) {
    irrigationRecommendation = 'Monitor soil moisture. Prepare irrigation systems.';
    alertLevel = 'yellow';
  } else if (moisturePercentage > 0.2) {
    irrigationRecommendation = 'Schedule irrigation soon to prevent crop stress.';
    alertLevel = 'orange';
  } else {
    irrigationRecommendation = 'Critical: Immediate irrigation required.';
    alertLevel = 'red';
  }

  return {
    moisturePercentage: Math.round(moisturePercentage * 100) / 100,
    date: new Date().toISOString(),
    forecast: forecast,
    irrigationRecommendation: irrigationRecommendation,
    alertLevel: alertLevel
  };
}

async function fetchPrecipitationData(latitude, longitude) {
  // Simulate GPM precipitation forecast
  const forecast = [];
  for (let i = 0; i < 7; i++) {
    const rainChance = Math.random();
    if (rainChance > 0.7) {
      forecast.push({
        day: i + 1,
        precipitation: Math.round((Math.random() * 20 + 5) * 10) / 10, // 5-25mm
        probability: Math.round(rainChance * 100)
      });
    } else {
      forecast.push({
        day: i + 1,
        precipitation: 0,
        probability: Math.round(rainChance * 100)
      });
    }
  }

  return {
    location: { latitude, longitude },
    forecast: forecast,
    lastUpdated: new Date().toISOString()
  };
}

function getSeasonalNDVI(latitude, month) {
  // Northern hemisphere growing season
  if (latitude > 0) {
    // Peak growing season: May-September
    if (month >= 5 && month <= 9) {
      return 0.6 + (Math.sin((month - 5) * Math.PI / 4) * 0.3);
    } else {
      return 0.2 + (Math.random() * 0.2);
    }
  } 
  // Southern hemisphere (reversed seasons)
  else {
    if (month <= 3 || month >= 11) {
      return 0.6 + (Math.sin(((month + 6) % 12 - 5) * Math.PI / 4) * 0.3);
    } else {
      return 0.2 + (Math.random() * 0.2);
    }
  }
}

function generatePlayerId() {
  return 'player_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// Start server
app.listen(PORT, () => {
  console.log(`🚀 NASA Farm Game Server running on port ${PORT}`);
  console.log(`📡 NASA API integration: ${NASA_API_KEY !== 'DEMO_KEY' ? 'Configured' : 'Using DEMO_KEY'}`);
  console.log(`🗄️  Database: Connecting to PostgreSQL...`);
});

module.exports = app;