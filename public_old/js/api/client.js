/**
 * API Client Module
 * 
 * Centralized API calls to Firebase Cloud Functions.
 */

import { CONFIG } from '../config/index.js';
import { getCurrentUser } from '../firebase/index.js';

const BASE_URL = CONFIG.apiBase;

/**
 * Make API request
 */
async function request(endpoint, options = {}) {
  const url = `${BASE_URL}/${endpoint}`;
  
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  // Add auth token if user is logged in
  const user = getCurrentUser();
  if (user) {
    try {
      const token = await user.getIdToken();
      headers['Authorization'] = `Bearer ${token}`;
    } catch (e) {
      console.warn('Could not get auth token:', e);
    }
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

/**
 * GET request
 */
async function get(endpoint, params = {}) {
  const searchParams = new URLSearchParams(params);
  const url = Object.keys(params).length ? `${endpoint}?${searchParams}` : endpoint;
  return request(url, { method: 'GET' });
}

/**
 * POST request
 */
async function post(endpoint, data = {}) {
  return request(endpoint, {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

// ============================================================
// API METHODS
// ============================================================

export const api = {
  // Dashboard
  getDashboardOverview: () => get('getDashboardOverview'),
  getSystemHealth: () => get('getSystemHealth'),
  
  // Markets
  listMarketsForRegion: (region) => get('listMarketsForRegion', { region }),
  getMarketDetail: (region, marketId) => get('getMarketDetail', { region, marketId }),
  getMarketsWithDivergence: (threshold = 0.1) => get('getMarketsWithDivergence', { threshold }),
  
  // Ensemble
  getEnsembleForecast: (marketId) => get('getEnsembleForecast', { marketId }),
  getEnsembleWeights: () => get('getEnsembleWeights'),
  getEnsembleStats: () => get('getEnsembleStats'),
  
  // Assessments
  getDeepAssessment: (region, marketId, force = false) => 
    post('getDeepAssessment', { region, marketId, force }),
  
  // Calibration
  getCalibrationReport: () => get('getCalibrationReport'),
  getCalibrationDrift: () => get('getCalibrationDrift'),
  
  // Velocity
  getVelocitySummary: () => get('getVelocitySummary'),
  getVelocityRankings: (limit = 20) => get('getVelocityRankings', { limit }),
  getMarketVelocity: (marketId) => get('getMarketVelocity', { marketId }),
  
  // Alerts
  getAlerts: (limit = 50) => get('getAlerts', { limit }),
  dismissAlert: (alertId) => post('dismissAlerts', { alertId }),
  
  // Intel
  getIntelFeed: (region, limit = 50) => {
    const params = { limit };
    if (region) params.region = region;
    return get('getIntelFeed', params);
  },
  
  // Diagnostics
  getSourceMatrix: () => get('getSourceMatrix'),
  diagAssessmentStatus: () => get('diagAssessmentStatus'),
  
  // Admin
  runDeepAssessmentsNow: () => post('runDeepAssessmentsNow'),
  generateEnsemblesNow: () => post('generateEnsemblesNow'),
  runScrapersNow: () => post('runScrapersNow')
};

export default api;
