/**
 * causality.js - Cross-Market Causality Graph for AIE
 * 
 * Tracks dependencies between markets:
 * - Iran→Oil price disruption
 * - Ukraine frontline collapse→NATO escalation
 * - Taiwan tensions→Semiconductor markets
 * - Propagates probability changes across linked markets
 */

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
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
// CAUSAL GRAPH DEFINITIONS
// ============================================================

/**
 * Predefined causal relationships between market categories
 * weight: how strongly source affects target (0-1)
 * lag: typical delay in hours before effect manifests
 * direction: 'positive' (both rise/fall together) or 'negative' (inverse)
 */
const CAUSAL_EDGES = [
  // Iran-Israel → Oil Markets
  {
    id: 'iran_israel_to_oil',
    source: { region: 'iran', keywords: ['iran', 'israel', 'strike', 'attack', 'nuclear'] },
    target: { region: 'commodities', keywords: ['oil', 'crude', 'energy', 'opec'] },
    weight: 0.7,
    lag: 24,
    direction: 'positive',
    description: 'Iran-Israel conflict increases oil disruption risk'
  },
  
  // Ukraine frontline → NATO escalation
  {
    id: 'ukraine_front_to_nato',
    source: { region: 'ukraine', keywords: ['frontline', 'collapse', 'breakthrough', 'offensive', 'kharkiv', 'donbas'] },
    target: { region: 'nato', keywords: ['nato', 'article 5', 'escalation', 'troops', 'intervention'] },
    weight: 0.6,
    lag: 48,
    direction: 'positive',
    description: 'Ukraine military setbacks increase NATO involvement risk'
  },
  
  // Ukraine → Russia sanctions
  {
    id: 'ukraine_to_sanctions',
    source: { region: 'ukraine', keywords: ['atrocity', 'civilian', 'war crime', 'attack'] },
    target: { region: 'russia', keywords: ['sanctions', 'embargo', 'swift', 'trade'] },
    weight: 0.5,
    lag: 72,
    direction: 'positive',
    description: 'Ukraine atrocities increase sanction probability'
  },
  
  // Russia escalation → Nuclear risk
  {
    id: 'russia_to_nuclear',
    source: { region: 'russia', keywords: ['nuclear', 'tactical', 'escalate', 'mobilization'] },
    target: { region: 'global', keywords: ['nuclear', 'ww3', 'world war', 'global conflict'] },
    weight: 0.8,
    lag: 12,
    direction: 'positive',
    description: 'Russian nuclear rhetoric increases global nuclear risk'
  },
  
  // Taiwan → Semiconductor
  {
    id: 'taiwan_to_chips',
    source: { region: 'taiwan', keywords: ['taiwan', 'china', 'invasion', 'blockade', 'strait'] },
    target: { region: 'commodities', keywords: ['semiconductor', 'chip', 'tsmc', 'nvidia'] },
    weight: 0.9,
    lag: 6,
    direction: 'positive',
    description: 'Taiwan tensions affect chip supply chain'
  },
  
  // Taiwan → US-China relations
  {
    id: 'taiwan_to_uschina',
    source: { region: 'taiwan', keywords: ['taiwan', 'defense', 'military', 'arms'] },
    target: { region: 'china', keywords: ['us china', 'trade war', 'sanctions', 'tariff'] },
    weight: 0.6,
    lag: 48,
    direction: 'positive',
    description: 'Taiwan defense moves affect US-China relations'
  },
  
  // Middle East → Oil
  {
    id: 'mideast_to_oil',
    source: { region: 'middle-east', keywords: ['saudi', 'gulf', 'houthi', 'shipping', 'red sea'] },
    target: { region: 'commodities', keywords: ['oil', 'crude', 'shipping', 'tanker'] },
    weight: 0.65,
    lag: 12,
    direction: 'positive',
    description: 'Middle East instability affects oil supply'
  },
  
  // North Korea → Regional tensions
  {
    id: 'nk_to_region',
    source: { region: 'north-korea', keywords: ['north korea', 'missile', 'test', 'nuclear', 'icbm'] },
    target: { region: 'asia', keywords: ['south korea', 'japan', 'defense', 'military'] },
    weight: 0.5,
    lag: 24,
    direction: 'positive',
    description: 'NK provocations increase regional military activity'
  },
  
  // Europe energy → Economic
  {
    id: 'energy_to_economy',
    source: { region: 'commodities', keywords: ['gas', 'lng', 'pipeline', 'energy crisis'] },
    target: { region: 'europe', keywords: ['recession', 'economy', 'inflation', 'industry'] },
    weight: 0.55,
    lag: 168, // 1 week
    direction: 'positive',
    description: 'Energy prices affect European economy'
  },
  
  // Global finance → Emerging markets
  {
    id: 'fed_to_emerging',
    source: { region: 'us', keywords: ['fed', 'interest rate', 'dollar', 'treasury'] },
    target: { region: 'global', keywords: ['emerging market', 'debt crisis', 'currency'] },
    weight: 0.6,
    lag: 48,
    direction: 'positive',
    description: 'Fed policy affects emerging market stability'
  }
];

// ============================================================
// CAUSAL GRAPH OPERATIONS
// ============================================================

/**
 * Match a market to causal graph nodes
 */
function matchMarketToNodes(market) {
  const text = `${market.question || ''} ${market.description || ''}`.toLowerCase();
  const region = (market.region || '').toLowerCase();
  
  const matches = {
    asSource: [],
    asTarget: []
  };
  
  for (const edge of CAUSAL_EDGES) {
    // Check if market matches source
    const sourceMatch = edge.source.keywords.some(kw => text.includes(kw.toLowerCase())) ||
                       edge.source.region === region;
    
    // Check if market matches target
    const targetMatch = edge.target.keywords.some(kw => text.includes(kw.toLowerCase())) ||
                       edge.target.region === region;
    
    if (sourceMatch) {
      matches.asSource.push({
        edgeId: edge.id,
        weight: edge.weight,
        lag: edge.lag,
        targetRegion: edge.target.region,
        description: edge.description
      });
    }
    
    if (targetMatch) {
      matches.asTarget.push({
        edgeId: edge.id,
        weight: edge.weight,
        lag: edge.lag,
        sourceRegion: edge.source.region,
        description: edge.description
      });
    }
  }
  
  return matches;
}

/**
 * Calculate propagated probability adjustment
 */
function calculatePropagation(sourceChange, edge) {
  // sourceChange: change in source probability (-1 to 1)
  // Returns recommended adjustment to target
  
  const rawAdjustment = sourceChange * edge.weight;
  
  // Apply direction
  const adjustment = edge.direction === 'negative' ? -rawAdjustment : rawAdjustment;
  
  // Dampen extreme adjustments
  const dampened = Math.sign(adjustment) * Math.min(Math.abs(adjustment), 0.15);
  
  return {
    adjustment: dampened,
    confidence: edge.weight,
    lagHours: edge.lag,
    reasoning: `${edge.description} (weight: ${edge.weight})`
  };
}

/**
 * Find all markets affected by a source market change
 */
async function findAffectedMarkets(sourceMarketId, probabilityChange) {
  const db = getDb();
  
  // Get source market
  const sourceSnap = await db.ref(`markets/${sourceMarketId}`).once('value');
  const sourceMarket = sourceSnap.val();
  
  if (!sourceMarket) {
    return { error: 'Source market not found' };
  }
  
  // Find which edges this market triggers
  const matches = matchMarketToNodes(sourceMarket);
  
  if (matches.asSource.length === 0) {
    return { 
      sourceMarket: sourceMarketId,
      affectedMarkets: [],
      message: 'No causal links from this market'
    };
  }
  
  // Find target markets
  const affectedMarkets = [];
  
  for (const edge of matches.asSource) {
    const fullEdge = CAUSAL_EDGES.find(e => e.id === edge.edgeId);
    if (!fullEdge) continue;
    
    // Search for markets matching target criteria
    const marketsSnap = await db.ref('markets')
      .orderByChild('region')
      .equalTo(fullEdge.target.region)
      .once('value');
    
    marketsSnap.forEach(child => {
      const targetMarket = child.val();
      const targetId = child.key;
      
      if (targetId === sourceMarketId) return; // Skip self
      
      // Check keyword match
      const text = `${targetMarket.question || ''} ${targetMarket.description || ''}`.toLowerCase();
      const keywordMatch = fullEdge.target.keywords.some(kw => text.includes(kw.toLowerCase()));
      
      if (keywordMatch) {
        const propagation = calculatePropagation(probabilityChange, fullEdge);
        
        affectedMarkets.push({
          marketId: targetId,
          question: targetMarket.question,
          currentProb: targetMarket.aieProbability || targetMarket.probability,
          edge: edge.edgeId,
          ...propagation
        });
      }
    });
  }
  
  return {
    sourceMarket: sourceMarketId,
    sourceQuestion: sourceMarket.question,
    probabilityChange,
    affectedMarkets: affectedMarkets.sort((a, b) => Math.abs(b.adjustment) - Math.abs(a.adjustment))
  };
}

/**
 * Record a causal event for tracking
 */
async function recordCausalEvent(sourceMarketId, probabilityChange, affectedMarkets) {
  const db = getDb();
  
  const event = {
    timestamp: Date.now(),
    sourceMarketId,
    probabilityChange,
    affectedCount: affectedMarkets.length,
    propagations: affectedMarkets.slice(0, 10).map(m => ({
      targetId: m.marketId,
      adjustment: m.adjustment,
      edge: m.edge
    }))
  };
  
  await db.ref('causality/events').push(event);
  
  // Update edge statistics
  for (const market of affectedMarkets) {
    await db.ref(`causality/edges/${market.edge}/triggers`).transaction(count => (count || 0) + 1);
  }
  
  return event;
}

/**
 * Apply causal propagation to affected markets
 */
async function applyCausalPropagation(sourceMarketId, probabilityChange, options = {}) {
  const { dryRun = true, minAdjustment = 0.02 } = options;
  const db = getDb();
  
  const affected = await findAffectedMarkets(sourceMarketId, probabilityChange);
  
  if (affected.error) {
    return affected;
  }
  
  const applied = [];
  const skipped = [];
  
  for (const market of affected.affectedMarkets) {
    if (Math.abs(market.adjustment) < minAdjustment) {
      skipped.push({
        marketId: market.marketId,
        reason: 'Adjustment below threshold',
        adjustment: market.adjustment
      });
      continue;
    }
    
    if (!dryRun) {
      // Actually apply the adjustment
      const currentSnap = await db.ref(`markets/${market.marketId}/aieProbability`).once('value');
      const current = currentSnap.val() || 0.5;
      const newProb = Math.max(0.01, Math.min(0.99, current + market.adjustment));
      
      await db.ref(`markets/${market.marketId}`).update({
        aieProbability: newProb,
        lastCausalUpdate: Date.now(),
        causalSource: sourceMarketId
      });
      
      applied.push({
        marketId: market.marketId,
        oldProb: current,
        newProb,
        adjustment: market.adjustment,
        edge: market.edge
      });
    } else {
      applied.push({
        marketId: market.marketId,
        wouldAdjust: market.adjustment,
        edge: market.edge,
        dryRun: true
      });
    }
  }
  
  // Record event
  if (!dryRun && applied.length > 0) {
    await recordCausalEvent(sourceMarketId, probabilityChange, applied);
  }
  
  return {
    sourceMarket: affected.sourceMarket,
    probabilityChange,
    dryRun,
    applied,
    skipped,
    summary: `${applied.length} markets ${dryRun ? 'would be' : 'were'} adjusted`
  };
}

// ============================================================
// CAUSAL GRAPH ANALYSIS
// ============================================================

/**
 * Get the full causal graph structure
 */
function getCausalGraph() {
  const nodes = new Set();
  const edges = [];
  
  for (const edge of CAUSAL_EDGES) {
    nodes.add(edge.source.region);
    nodes.add(edge.target.region);
    
    edges.push({
      id: edge.id,
      source: edge.source.region,
      target: edge.target.region,
      weight: edge.weight,
      lag: edge.lag,
      direction: edge.direction,
      description: edge.description
    });
  }
  
  return {
    nodes: Array.from(nodes).map(n => ({ id: n, label: n })),
    edges,
    stats: {
      nodeCount: nodes.size,
      edgeCount: edges.length
    }
  };
}

/**
 * Find upstream causes for a market
 */
async function findUpstreamCauses(marketId) {
  const db = getDb();
  
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  const matches = matchMarketToNodes(market);
  
  const upstreamCauses = matches.asTarget.map(edge => {
    const fullEdge = CAUSAL_EDGES.find(e => e.id === edge.edgeId);
    return {
      edgeId: edge.edgeId,
      sourceRegion: fullEdge.source.region,
      keywords: fullEdge.source.keywords,
      weight: edge.weight,
      lag: edge.lag,
      description: fullEdge.description
    };
  });
  
  return {
    marketId,
    question: market.question,
    region: market.region,
    upstreamCauses,
    message: upstreamCauses.length === 0 
      ? 'No known upstream causes' 
      : `${upstreamCauses.length} potential upstream influences`
  };
}

/**
 * Find downstream effects for a market
 */
async function findDownstreamEffects(marketId) {
  const db = getDb();
  
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  const matches = matchMarketToNodes(market);
  
  const downstreamEffects = matches.asSource.map(edge => {
    const fullEdge = CAUSAL_EDGES.find(e => e.id === edge.edgeId);
    return {
      edgeId: edge.edgeId,
      targetRegion: fullEdge.target.region,
      keywords: fullEdge.target.keywords,
      weight: edge.weight,
      lag: edge.lag,
      description: fullEdge.description
    };
  });
  
  return {
    marketId,
    question: market.question,
    region: market.region,
    downstreamEffects,
    message: downstreamEffects.length === 0 
      ? 'No known downstream effects' 
      : `${downstreamEffects.length} potential downstream impacts`
  };
}

/**
 * Get causal chain analysis
 */
async function getCausalChain(startMarketId, depth = 3) {
  const chain = {
    start: startMarketId,
    depth,
    levels: []
  };
  
  let currentMarkets = [startMarketId];
  const visited = new Set([startMarketId]);
  
  for (let level = 0; level < depth; level++) {
    const levelEffects = [];
    
    for (const marketId of currentMarkets) {
      const effects = await findDownstreamEffects(marketId);
      if (!effects.error && effects.downstreamEffects.length > 0) {
        levelEffects.push({
          sourceMarket: marketId,
          effects: effects.downstreamEffects
        });
      }
    }
    
    if (levelEffects.length === 0) break;
    
    chain.levels.push({
      level: level + 1,
      effects: levelEffects
    });
    
    // Get next level markets (by region, since we don't have specific IDs)
    currentMarkets = levelEffects
      .flatMap(e => e.effects.map(eff => eff.targetRegion))
      .filter(r => !visited.has(r));
    
    currentMarkets.forEach(m => visited.add(m));
  }
  
  return chain;
}

// ============================================================
// SCHEDULED JOBS
// ============================================================

/**
 * Hourly causal propagation check
 */
exports.checkCausalPropagation = onSchedule({
  schedule: "30 * * * *", // 30 minutes past each hour
  timeZone: "UTC",
  memory: "512MiB",
  timeoutSeconds: 120
}, async (event) => {
  logger.info("Running causal propagation check");
  
  try {
    const db = getDb();
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    
    // Find markets with significant recent probability changes
    const marketsSnap = await db.ref('markets').once('value');
    const significantChanges = [];
    
    marketsSnap.forEach(child => {
      const market = child.val();
      const marketId = child.key;
      
      if (!market.active) return;
      
      // Check for recent significant change
      const priceHistory = market.priceHistory || [];
      if (priceHistory.length < 2) return;
      
      const recent = priceHistory[priceHistory.length - 1];
      const earlier = priceHistory.find(p => p.timestamp < oneHourAgo);
      
      if (earlier && recent) {
        const change = recent.probability - earlier.probability;
        if (Math.abs(change) >= 0.10) { // 10%+ change
          significantChanges.push({
            marketId,
            change,
            question: market.question
          });
        }
      }
    });
    
    // Process propagations
    let propagated = 0;
    for (const change of significantChanges) {
      const result = await applyCausalPropagation(change.marketId, change.change, {
        dryRun: false,
        minAdjustment: 0.03
      });
      
      if (result.applied && result.applied.length > 0) {
        propagated += result.applied.length;
        logger.info(`Propagated from ${change.marketId}: ${result.applied.length} markets adjusted`);
      }
    }
    
    logger.info(`Causal check complete: ${significantChanges.length} source changes, ${propagated} propagations`);
    
  } catch (error) {
    logger.error("Causal propagation check failed:", error);
  }
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get the causal graph structure
 */
exports.getCausalGraph = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const graph = getCausalGraph();
    return res.json({ ok: true, graph });
  } catch (error) {
    logger.error("getCausalGraph error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Find markets affected by a source market
 */
exports.findAffectedMarkets = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, probabilityChange = 0.10 } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const affected = await findAffectedMarkets(marketId, parseFloat(probabilityChange));
    return res.json({ ok: true, ...affected });
    
  } catch (error) {
    logger.error("findAffectedMarkets error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Apply causal propagation
 */
exports.applyCausalPropagation = onRequest({
  timeoutSeconds: 120
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, probabilityChange, dryRun = true, minAdjustment = 0.02 } = req.body;
    
    if (!marketId || probabilityChange === undefined) {
      return res.status(400).json({ error: "marketId and probabilityChange required" });
    }
    
    const result = await applyCausalPropagation(marketId, parseFloat(probabilityChange), {
      dryRun: dryRun !== false,
      minAdjustment: parseFloat(minAdjustment)
    });
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("applyCausalPropagation error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Find upstream causes for a market
 */
exports.findUpstreamCauses = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const causes = await findUpstreamCauses(marketId);
    return res.json({ ok: true, ...causes });
    
  } catch (error) {
    logger.error("findUpstreamCauses error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Find downstream effects for a market
 */
exports.findDownstreamEffects = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const effects = await findDownstreamEffects(marketId);
    return res.json({ ok: true, ...effects });
    
  } catch (error) {
    logger.error("findDownstreamEffects error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get causal chain analysis
 */
exports.getCausalChain = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, depth = 3 } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const chain = await getCausalChain(marketId, parseInt(depth));
    return res.json({ ok: true, ...chain });
    
  } catch (error) {
    logger.error("getCausalChain error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Add a custom causal edge
 */
exports.addCausalEdge = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { 
      sourceRegion, sourceKeywords, 
      targetRegion, targetKeywords,
      weight = 0.5, lag = 24, direction = 'positive',
      description
    } = req.body;
    
    if (!sourceRegion || !targetRegion || !sourceKeywords || !targetKeywords) {
      return res.status(400).json({ 
        error: "sourceRegion, sourceKeywords, targetRegion, targetKeywords required" 
      });
    }
    
    const db = getDb();
    const edgeId = `custom_${sourceRegion}_to_${targetRegion}_${Date.now()}`;
    
    const edge = {
      id: edgeId,
      source: { region: sourceRegion, keywords: sourceKeywords },
      target: { region: targetRegion, keywords: targetKeywords },
      weight: parseFloat(weight),
      lag: parseInt(lag),
      direction,
      description: description || `${sourceRegion} affects ${targetRegion}`,
      custom: true,
      createdAt: Date.now()
    };
    
    await db.ref(`causality/custom_edges/${edgeId}`).set(edge);
    
    return res.json({ ok: true, edge });
    
  } catch (error) {
    logger.error("addCausalEdge error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get causal event history
 */
exports.getCausalEvents = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { limit = 50 } = req.query;
    const db = getDb();
    
    const snap = await db.ref('causality/events')
      .orderByChild('timestamp')
      .limitToLast(parseInt(limit))
      .once('value');
    
    const events = [];
    snap.forEach(child => events.push({ id: child.key, ...child.val() }));
    
    return res.json({ 
      ok: true, 
      events: events.reverse(),
      count: events.length
    });
    
  } catch (error) {
    logger.error("getCausalEvents error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // Scheduled
  checkCausalPropagation: exports.checkCausalPropagation,
  
  // HTTP endpoints
  getCausalGraph: exports.getCausalGraph,
  findAffectedMarkets: exports.findAffectedMarkets,
  applyCausalPropagation: exports.applyCausalPropagation,
  findUpstreamCauses: exports.findUpstreamCauses,
  findDownstreamEffects: exports.findDownstreamEffects,
  getCausalChain: exports.getCausalChain,
  addCausalEdge: exports.addCausalEdge,
  getCausalEvents: exports.getCausalEvents,
  
  // Functions for other modules
  matchMarketToNodes,
  calculatePropagation,
  CAUSAL_EDGES
};