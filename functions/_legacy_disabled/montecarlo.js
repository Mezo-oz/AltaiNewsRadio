/**
 * montecarlo.js - Monte Carlo Simulation for AIE
 * 
 * Probabilistic scenario modeling:
 * - Scenario trees with branching outcomes
 * - Time-evolution projections
 * - What-if analysis
 * - Confidence intervals
 * - Correlated event simulation
 */

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}

function getDb() {
  return admin.database();
}

function setCorsHeaders(req, res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

// ============================================================
// SIMULATION CONFIGURATION
// ============================================================

const SIMULATION_CONFIG = {
  defaultIterations: 1000,
  maxIterations: 10000,
  timeHorizons: [7, 14, 30, 60, 90], // Days
  volatilityMultiplier: 1.5,
  correlationDecay: 0.8 // How much correlation decreases over time
};

// ============================================================
// RANDOM NUMBER GENERATION
// ============================================================

/**
 * Generate random number from normal distribution (Box-Muller)
 */
function randomNormal(mean = 0, stdDev = 1) {
  const u1 = Math.random();
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + stdDev * z;
}

/**
 * Generate correlated random numbers
 */
function correlatedRandom(correlation, base = null) {
  const independent = randomNormal();
  if (base === null) return independent;
  
  return correlation * base + Math.sqrt(1 - correlation * correlation) * independent;
}

/**
 * Clamp probability to valid range
 */
function clampProbability(p) {
  return Math.max(0.001, Math.min(0.999, p));
}

// ============================================================
// SINGLE MARKET SIMULATION
// ============================================================

/**
 * Simulate a single market's probability over time
 */
function simulateMarketPath(startProb, volatility, days, shocks = []) {
  const path = [{ day: 0, probability: startProb }];
  let currentProb = startProb;
  
  for (let day = 1; day <= days; day++) {
    // Daily drift (slight mean reversion)
    const meanReversion = (0.5 - currentProb) * 0.02;
    
    // Random walk component
    const randomComponent = randomNormal(0, volatility);
    
    // Check for shocks
    const shock = shocks.find(s => s.day === day);
    const shockEffect = shock ? shock.impact : 0;
    
    // Update probability
    currentProb = clampProbability(
      currentProb + meanReversion + randomComponent + shockEffect
    );
    
    path.push({ day, probability: currentProb });
  }
  
  return path;
}

/**
 * Run Monte Carlo simulation for a single market
 */
function simulateMarket(market, options = {}) {
  const {
    iterations = SIMULATION_CONFIG.defaultIterations,
    days = 30,
    shocks = []
  } = options;
  
  const startProb = market.aieProbability || market.probability || 0.5;
  
  // Estimate volatility from price history
  const priceHistory = market.priceHistory || [];
  let volatility = 0.02; // Default 2% daily volatility
  
  if (priceHistory.length > 5) {
    const changes = [];
    for (let i = 1; i < priceHistory.length; i++) {
      changes.push(Math.abs(priceHistory[i].probability - priceHistory[i-1].probability));
    }
    volatility = changes.reduce((a, b) => a + b, 0) / changes.length;
    volatility = Math.max(0.01, Math.min(0.10, volatility)); // Clamp
  }
  
  // Run simulations
  const simulations = [];
  const finalProbs = [];
  
  for (let i = 0; i < iterations; i++) {
    const path = simulateMarketPath(startProb, volatility, days, shocks);
    simulations.push(path);
    finalProbs.push(path[path.length - 1].probability);
  }
  
  // Calculate statistics
  finalProbs.sort((a, b) => a - b);
  
  const mean = finalProbs.reduce((a, b) => a + b, 0) / iterations;
  const median = finalProbs[Math.floor(iterations / 2)];
  const p5 = finalProbs[Math.floor(iterations * 0.05)];
  const p25 = finalProbs[Math.floor(iterations * 0.25)];
  const p75 = finalProbs[Math.floor(iterations * 0.75)];
  const p95 = finalProbs[Math.floor(iterations * 0.95)];
  
  // Calculate probability of resolution (crossing 90% or 10%)
  const resolveYes = finalProbs.filter(p => p > 0.90).length / iterations;
  const resolveNo = finalProbs.filter(p => p < 0.10).length / iterations;
  
  return {
    marketId: market.id,
    question: market.question,
    startProbability: startProb,
    volatility,
    days,
    iterations,
    statistics: {
      mean: mean.toFixed(4),
      median: median.toFixed(4),
      percentile5: p5.toFixed(4),
      percentile25: p25.toFixed(4),
      percentile75: p75.toFixed(4),
      percentile95: p95.toFixed(4),
      standardDev: Math.sqrt(
        finalProbs.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / iterations
      ).toFixed(4)
    },
    resolutionProbability: {
      yes: (resolveYes * 100).toFixed(1) + '%',
      no: (resolveNo * 100).toFixed(1) + '%',
      uncertain: ((1 - resolveYes - resolveNo) * 100).toFixed(1) + '%'
    },
    confidenceInterval: {
      '90%': `${(p5 * 100).toFixed(1)}% - ${(p95 * 100).toFixed(1)}%`,
      '50%': `${(p25 * 100).toFixed(1)}% - ${(p75 * 100).toFixed(1)}%`
    }
  };
}

// ============================================================
// MULTI-MARKET CORRELATED SIMULATION
// ============================================================

/**
 * Build correlation matrix from causal graph
 */
async function buildCorrelationMatrix(marketIds) {
  const db = getDb();
  const n = marketIds.length;
  const matrix = Array(n).fill(null).map(() => Array(n).fill(0));
  
  // Diagonal = 1
  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1;
  }
  
  // Try to load causal edges
  try {
    const causality = require('./causality');
    
    for (let i = 0; i < n; i++) {
      const marketSnap = await db.ref(`markets/${marketIds[i]}`).once('value');
      const market = marketSnap.val();
      if (!market) continue;
      
      const matches = causality.matchMarketToNodes(market);
      
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        
        const otherSnap = await db.ref(`markets/${marketIds[j]}`).once('value');
        const otherMarket = otherSnap.val();
        if (!otherMarket) continue;
        
        // Check if there's a causal link
        for (const edge of matches.asSource) {
          const fullEdge = causality.CAUSAL_EDGES.find(e => e.id === edge.edgeId);
          if (fullEdge && fullEdge.target.region === otherMarket.region) {
            matrix[i][j] = fullEdge.weight * 0.7; // Causal correlation
            matrix[j][i] = fullEdge.weight * 0.5; // Reverse correlation (weaker)
          }
        }
        
        // Same region = moderate correlation
        if (market.region === otherMarket.region && matrix[i][j] === 0) {
          matrix[i][j] = 0.3;
          matrix[j][i] = 0.3;
        }
      }
    }
  } catch (e) {
    logger.warn("Could not build correlation matrix from causality:", e.message);
    // Default to region-based correlation
  }
  
  return matrix;
}

/**
 * Run correlated simulation across multiple markets
 */
async function simulateCorrelatedMarkets(markets, options = {}) {
  const {
    iterations = 500,
    days = 30
  } = options;
  
  const marketIds = markets.map(m => m.id);
  const correlationMatrix = await buildCorrelationMatrix(marketIds);
  
  // Get starting probabilities and volatilities
  const startProbs = markets.map(m => m.aieProbability || m.probability || 0.5);
  const volatilities = markets.map(m => {
    const history = m.priceHistory || [];
    if (history.length < 3) return 0.02;
    
    const changes = [];
    for (let i = 1; i < history.length; i++) {
      changes.push(Math.abs(history[i].probability - history[i-1].probability));
    }
    return Math.max(0.01, Math.min(0.08, changes.reduce((a, b) => a + b, 0) / changes.length));
  });
  
  // Run simulations
  const results = markets.map((m, idx) => ({
    marketId: m.id,
    question: m.question,
    startProbability: startProbs[idx],
    finalProbs: []
  }));
  
  for (let iter = 0; iter < iterations; iter++) {
    // Generate correlated random numbers for this iteration
    const baseRandoms = markets.map(() => randomNormal());
    
    const currentProbs = [...startProbs];
    
    for (let day = 1; day <= days; day++) {
      // Generate correlated shocks
      const dayRandoms = markets.map((_, i) => {
        let shock = 0;
        for (let j = 0; j < markets.length; j++) {
          shock += correlationMatrix[i][j] * baseRandoms[j] * volatilities[j];
        }
        return shock;
      });
      
      // Update probabilities
      for (let i = 0; i < markets.length; i++) {
        const meanReversion = (0.5 - currentProbs[i]) * 0.01;
        currentProbs[i] = clampProbability(
          currentProbs[i] + meanReversion + dayRandoms[i]
        );
      }
      
      // Refresh random base for next day
      for (let i = 0; i < markets.length; i++) {
        baseRandoms[i] = correlatedRandom(
          SIMULATION_CONFIG.correlationDecay,
          baseRandoms[i]
        );
      }
    }
    
    // Record final probabilities
    for (let i = 0; i < markets.length; i++) {
      results[i].finalProbs.push(currentProbs[i]);
    }
  }
  
  // Calculate statistics for each market
  for (const result of results) {
    result.finalProbs.sort((a, b) => a - b);
    const probs = result.finalProbs;
    const n = probs.length;
    
    result.statistics = {
      mean: (probs.reduce((a, b) => a + b, 0) / n).toFixed(4),
      median: probs[Math.floor(n / 2)].toFixed(4),
      p5: probs[Math.floor(n * 0.05)].toFixed(4),
      p95: probs[Math.floor(n * 0.95)].toFixed(4)
    };
    
    result.confidenceInterval = `${(probs[Math.floor(n * 0.05)] * 100).toFixed(1)}% - ${(probs[Math.floor(n * 0.95)] * 100).toFixed(1)}%`;
    
    delete result.finalProbs; // Don't return raw data
  }
  
  return {
    markets: results,
    correlationMatrix,
    iterations,
    days
  };
}

// ============================================================
// SCENARIO TREES
// ============================================================

/**
 * Generate scenario tree with branching outcomes
 */
async function generateScenarioTree(marketId, options = {}) {
  const { depth = 3, branchingFactor = 3 } = options;
  const db = getDb();
  
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  const startProb = market.aieProbability || market.probability || 0.5;
  
  // Define scenario types
  const scenarios = [
    { name: 'Bullish', probChange: 0.15, likelihood: 0.25 },
    { name: 'Neutral', probChange: 0.0, likelihood: 0.50 },
    { name: 'Bearish', probChange: -0.15, likelihood: 0.25 }
  ];
  
  function buildTree(currentProb, currentDepth, path) {
    if (currentDepth >= depth) {
      return {
        probability: currentProb,
        path,
        isLeaf: true
      };
    }
    
    const branches = scenarios.map(scenario => {
      const newProb = clampProbability(currentProb + scenario.probChange);
      return {
        scenario: scenario.name,
        probability: newProb,
        likelihood: scenario.likelihood,
        children: buildTree(
          newProb, 
          currentDepth + 1, 
          [...path, scenario.name]
        )
      };
    });
    
    return {
      probability: currentProb,
      path,
      branches,
      isLeaf: false
    };
  }
  
  const tree = buildTree(startProb, 0, []);
  
  // Calculate leaf probabilities
  function getLeaves(node, cumulativeLikelihood = 1) {
    if (node.isLeaf) {
      return [{
        path: node.path,
        probability: node.probability,
        pathLikelihood: cumulativeLikelihood
      }];
    }
    
    let leaves = [];
    for (const branch of node.branches) {
      leaves = leaves.concat(
        getLeaves(branch.children, cumulativeLikelihood * branch.likelihood)
      );
    }
    return leaves;
  }
  
  const leaves = getLeaves(tree);
  
  // Expected final probability
  const expectedFinal = leaves.reduce(
    (sum, leaf) => sum + leaf.probability * leaf.pathLikelihood, 0
  );
  
  return {
    marketId,
    question: market.question,
    startProbability: startProb,
    depth,
    tree,
    outcomes: leaves.sort((a, b) => b.pathLikelihood - a.pathLikelihood),
    expectedFinalProbability: expectedFinal.toFixed(4),
    summary: {
      totalScenarios: leaves.length,
      mostLikely: leaves[0].path.join(' → '),
      mostLikelyProb: (leaves[0].probability * 100).toFixed(1) + '%',
      bestCase: (Math.max(...leaves.map(l => l.probability)) * 100).toFixed(1) + '%',
      worstCase: (Math.min(...leaves.map(l => l.probability)) * 100).toFixed(1) + '%'
    }
  };
}

// ============================================================
// WHAT-IF ANALYSIS
// ============================================================

/**
 * Run what-if simulation with custom shock
 */
async function runWhatIfSimulation(marketId, shock, options = {}) {
  const {
    iterations = 500,
    days = 30,
    shockDay = 1
  } = options;
  
  const db = getDb();
  
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  // Baseline simulation (no shock)
  const baseline = simulateMarket(market, { iterations, days });
  
  // Shocked simulation
  const shocked = simulateMarket(market, {
    iterations,
    days,
    shocks: [{ day: shockDay, impact: shock }]
  });
  
  return {
    marketId,
    question: market.question,
    shock: {
      magnitude: (shock * 100).toFixed(1) + '%',
      day: shockDay
    },
    baseline: {
      meanFinal: baseline.statistics.mean,
      confidence90: baseline.confidenceInterval['90%']
    },
    withShock: {
      meanFinal: shocked.statistics.mean,
      confidence90: shocked.confidenceInterval['90%']
    },
    impact: {
      meanChange: ((parseFloat(shocked.statistics.mean) - parseFloat(baseline.statistics.mean)) * 100).toFixed(2) + '%',
      resolutionChange: {
        yesProb: `${baseline.resolutionProbability.yes} → ${shocked.resolutionProbability.yes}`,
        noProb: `${baseline.resolutionProbability.no} → ${shocked.resolutionProbability.no}`
      }
    }
  };
}

/**
 * Sensitivity analysis - test multiple shock sizes
 */
async function runSensitivityAnalysis(marketId, options = {}) {
  const {
    shockSizes = [-0.20, -0.10, -0.05, 0.05, 0.10, 0.20],
    iterations = 300,
    days = 30
  } = options;
  
  const db = getDb();
  
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  const results = [];
  
  for (const shock of shockSizes) {
    const sim = simulateMarket(market, {
      iterations,
      days,
      shocks: [{ day: 1, impact: shock }]
    });
    
    results.push({
      shock: (shock * 100).toFixed(0) + '%',
      meanFinal: parseFloat(sim.statistics.mean),
      resolveYes: sim.resolutionProbability.yes,
      resolveNo: sim.resolutionProbability.no
    });
  }
  
  return {
    marketId,
    question: market.question,
    startProbability: market.aieProbability || market.probability,
    iterations,
    days,
    sensitivity: results
  };
}

// ============================================================
// TIME HORIZON ANALYSIS
// ============================================================

/**
 * Analyze probability evolution over multiple time horizons
 */
async function analyzeTimeHorizons(marketId, options = {}) {
  const {
    horizons = SIMULATION_CONFIG.timeHorizons,
    iterations = 500
  } = options;
  
  const db = getDb();
  
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  const results = [];
  
  for (const days of horizons) {
    const sim = simulateMarket(market, { iterations, days });
    
    results.push({
      horizon: `${days} days`,
      mean: parseFloat(sim.statistics.mean),
      confidence90: sim.confidenceInterval['90%'],
      resolveYes: sim.resolutionProbability.yes,
      resolveNo: sim.resolutionProbability.no
    });
  }
  
  return {
    marketId,
    question: market.question,
    startProbability: market.aieProbability || market.probability,
    iterations,
    horizons: results
  };
}

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Run Monte Carlo simulation for a market
 */
exports.runMonteCarloSimulation = onRequest({
  timeoutSeconds: 60,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, iterations = 1000, days = 30 } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const db = getDb();
    const marketSnap = await db.ref(`markets/${marketId}`).once('value');
    const market = { id: marketId, ...marketSnap.val() };
    
    if (!market.question) {
      return res.status(404).json({ error: "Market not found" });
    }
    
    const result = simulateMarket(market, {
      iterations: Math.min(parseInt(iterations), SIMULATION_CONFIG.maxIterations),
      days: parseInt(days)
    });
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("runMonteCarloSimulation error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Run correlated simulation across markets
 */
exports.runCorrelatedSimulation = onRequest({
  timeoutSeconds: 120,
  memory: "1GiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketIds, region, iterations = 500, days = 30 } = req.body;
    
    const db = getDb();
    let markets = [];
    
    if (marketIds && marketIds.length > 0) {
      for (const id of marketIds.slice(0, 10)) {
        const snap = await db.ref(`markets/${id}`).once('value');
        if (snap.val()) {
          markets.push({ id, ...snap.val() });
        }
      }
    } else if (region) {
      const snap = await db.ref('markets')
        .orderByChild('region')
        .equalTo(region)
        .once('value');
      
      snap.forEach(child => {
        if (child.val().active) {
          markets.push({ id: child.key, ...child.val() });
        }
      });
      markets = markets.slice(0, 10);
    } else {
      return res.status(400).json({ error: "marketIds or region required" });
    }
    
    if (markets.length < 2) {
      return res.status(400).json({ error: "Need at least 2 markets for correlated simulation" });
    }
    
    const result = await simulateCorrelatedMarkets(markets, {
      iterations: Math.min(parseInt(iterations), 1000),
      days: parseInt(days)
    });
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("runCorrelatedSimulation error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Generate scenario tree
 */
exports.getScenarioTree = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, depth = 3 } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const tree = await generateScenarioTree(marketId, {
      depth: Math.min(parseInt(depth), 4)
    });
    
    return res.json({ ok: true, ...tree });
    
  } catch (error) {
    logger.error("getScenarioTree error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Run what-if analysis
 */
exports.runWhatIf = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, shock, shockDay = 1, iterations = 500, days = 30 } = req.body;
    
    if (!marketId || shock === undefined) {
      return res.status(400).json({ error: "marketId and shock required" });
    }
    
    const result = await runWhatIfSimulation(marketId, parseFloat(shock), {
      iterations: parseInt(iterations),
      days: parseInt(days),
      shockDay: parseInt(shockDay)
    });
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("runWhatIf error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Run sensitivity analysis
 */
exports.runSensitivityAnalysis = onRequest({
  timeoutSeconds: 120
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, shockSizes, iterations = 300, days = 30 } = req.body;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const result = await runSensitivityAnalysis(marketId, {
      shockSizes: shockSizes || [-0.20, -0.10, -0.05, 0.05, 0.10, 0.20],
      iterations: parseInt(iterations),
      days: parseInt(days)
    });
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("runSensitivityAnalysis error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Analyze multiple time horizons
 */
exports.analyzeTimeHorizons = onRequest({
  timeoutSeconds: 120
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, horizons, iterations = 500 } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const result = await analyzeTimeHorizons(marketId, {
      horizons: horizons ? horizons.split(',').map(h => parseInt(h)) : undefined,
      iterations: parseInt(iterations)
    });
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("analyzeTimeHorizons error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // HTTP endpoints
  runMonteCarloSimulation: exports.runMonteCarloSimulation,
  runCorrelatedSimulation: exports.runCorrelatedSimulation,
  getScenarioTree: exports.getScenarioTree,
  runWhatIf: exports.runWhatIf,
  runSensitivityAnalysis: exports.runSensitivityAnalysis,
  analyzeTimeHorizons: exports.analyzeTimeHorizons,
  
  // Functions for other modules
  simulateMarket,
  simulateCorrelatedMarkets,
  generateScenarioTree,
  runWhatIfSimulation,
  SIMULATION_CONFIG
};