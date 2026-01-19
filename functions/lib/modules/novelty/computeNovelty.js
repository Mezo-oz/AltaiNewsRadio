"use strict";
/**
 * NOVELTY COMPUTATION MODULE
 *
 * Pure, deterministic TF-IDF + cosine similarity implementation.
 *
 * NO neural networks.
 * NO external services.
 * NO ML libraries.
 *
 * This is deliberately simple. Sophistication is not the goal.
 * Novelty guides attention; base rates govern belief.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeNoveltyBatch = computeNoveltyBatch;
exports.computeNovelty = computeNovelty;
exports.getNoveltyAdvisory = getNoveltyAdvisory;
const config_1 = require("./config");
// ═══════════════════════════════════════════════════════════════════════════════
// TOKENIZATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Simple whitespace + punctuation tokenizer.
 * Lowercases and removes non-alphanumeric characters.
 */
function tokenize(text) {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(token => token.length >= 2);
}
/**
 * Build IDF model from a corpus of documents.
 */
function buildIdfModel(documents) {
    const docCount = documents.length;
    const termDocCounts = {};
    // Count documents containing each term
    for (const doc of documents) {
        const uniqueTerms = new Set(doc);
        for (const term of uniqueTerms) {
            termDocCounts[term] = (termDocCounts[term] || 0) + 1;
        }
    }
    // Compute IDF, filtering by df thresholds
    const idf = {};
    const vocabulary = new Set();
    const maxDf = Math.floor(docCount * config_1.TFIDF_CONFIG.maxDfRatio);
    for (const [term, df] of Object.entries(termDocCounts)) {
        if (df >= config_1.TFIDF_CONFIG.minDf && df <= maxDf) {
            // Standard IDF: log(N / df)
            idf[term] = Math.log(docCount / df);
            vocabulary.add(term);
        }
    }
    return { idf, vocabulary };
}
/**
 * Compute TF-IDF vector for a single document.
 */
function computeTfIdf(tokens, model) {
    const vector = {};
    // Count term frequencies
    const tf = {};
    for (const token of tokens) {
        if (model.vocabulary.has(token)) {
            tf[token] = (tf[token] || 0) + 1;
        }
    }
    // Compute TF-IDF
    for (const [term, count] of Object.entries(tf)) {
        const termFreq = config_1.TFIDF_CONFIG.sublinearTf
            ? 1 + Math.log(count)
            : count;
        vector[term] = termFreq * (model.idf[term] || 0);
    }
    // Normalize to unit length
    if (config_1.TFIDF_CONFIG.normalize) {
        const magnitude = Math.sqrt(Object.values(vector).reduce((sum, val) => sum + val * val, 0));
        if (magnitude > 0) {
            for (const term of Object.keys(vector)) {
                vector[term] /= magnitude;
            }
        }
    }
    return vector;
}
// ═══════════════════════════════════════════════════════════════════════════════
// COSINE SIMILARITY
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Compute cosine similarity between two TF-IDF vectors.
 * Returns value in [0, 1] where 1 = identical.
 */
function cosineSimilarity(a, b) {
    let dotProduct = 0;
    // Only iterate over terms present in both vectors
    for (const term of Object.keys(a)) {
        if (term in b) {
            dotProduct += a[term] * b[term];
        }
    }
    // Vectors are already normalized, so dot product = cosine similarity
    return Math.max(0, Math.min(1, dotProduct));
}
// ═══════════════════════════════════════════════════════════════════════════════
// NOVELTY SCORE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Compute raw novelty score for a document.
 *
 * novelty = 1 - max(similarity to any document in window)
 *
 * - High novelty (near 1): Very different from recent baseline
 * - Low novelty (near 0): Similar to something in the window
 */
function computeNoveltyScore(targetVector, windowVectors) {
    if (windowVectors.length === 0) {
        // No baseline → assume maximum novelty
        return 1.0;
    }
    let maxSimilarity = 0;
    for (const windowVector of windowVectors) {
        const similarity = cosineSimilarity(targetVector, windowVector);
        if (similarity > maxSimilarity) {
            maxSimilarity = similarity;
        }
    }
    return 1.0 - maxSimilarity;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PERCENTILE NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Convert raw novelty scores to percentiles within a batch.
 *
 * Percentile = fraction of scores that are lower than this one.
 *
 * ⚠️ IMPORTANT: Percentiles are relative within the current baseline window.
 * They are NOT global novelty measures. A 90th percentile event is unusual
 * relative to the recent 50 events, not relative to all historical OSINT.
 */
function toPercentiles(scores) {
    const n = scores.length;
    if (n === 0)
        return [];
    if (n === 1)
        return [0.5]; // Single item → median
    // Sort indices by score
    const indexed = scores.map((score, idx) => ({ score, idx }));
    indexed.sort((a, b) => a.score - b.score);
    // Assign percentile ranks
    const percentiles = new Array(n);
    for (let rank = 0; rank < n; rank++) {
        // Percentile = (rank + 0.5) / n
        // This avoids 0 and 1 exactly
        percentiles[indexed[rank].idx] = (rank + 0.5) / n;
    }
    return percentiles;
}
// ═══════════════════════════════════════════════════════════════════════════════
// BAND ASSIGNMENT
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Assign novelty band based on percentile.
 *
 * Thresholds are AUTHORITATIVE and FROZEN.
 */
function assignBand(percentile) {
    if (percentile >= config_1.NOVELTY_BAND_THRESHOLDS.HIGH) {
        return 'high';
    }
    else if (percentile <= config_1.NOVELTY_BAND_THRESHOLDS.LOW) {
        return 'low';
    }
    else {
        return 'mid';
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// BATCH COMPUTATION (for exploratory / batch analysis)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Compute novelty for a batch of OSINT events.
 *
 * Events MUST be ordered by timestamp (oldest first).
 * Each event's novelty is computed relative to a sliding window
 * of the previous N events.
 *
 * NOTE: This builds IDF over all events, which is acceptable for batch
 * analysis but not ideal for incremental computation. Use computeNovelty()
 * for probe integration.
 *
 * @param events - Ordered list of events (oldest first)
 * @param windowSize - Number of previous events to compare against
 * @returns Novelty scores, percentiles, and bands for each event
 */
function computeNoveltyBatch(events, windowSize = config_1.NOVELTY_WINDOW_SIZE) {
    const n = events.length;
    if (n === 0) {
        return {
            results: [],
            windowSize,
            computedAt: new Date().toISOString(),
        };
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 1: Tokenize all documents
    // ═══════════════════════════════════════════════════════════════════════════
    const tokenizedDocs = events.map(e => tokenize(e.text));
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 2: Build IDF model from full corpus
    // (Acceptable for batch mode; use computeNovelty for incremental)
    // ═══════════════════════════════════════════════════════════════════════════
    const idfModel = buildIdfModel(tokenizedDocs);
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 3: Compute TF-IDF vectors for all documents
    // ═══════════════════════════════════════════════════════════════════════════
    const vectors = tokenizedDocs.map(tokens => computeTfIdf(tokens, idfModel));
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 4: Compute raw novelty scores with sliding window
    // ═══════════════════════════════════════════════════════════════════════════
    const rawScores = [];
    for (let i = 0; i < n; i++) {
        // Window = previous `windowSize` events (not including current)
        const windowStart = Math.max(0, i - windowSize);
        const windowEnd = i;
        const windowVectors = vectors.slice(windowStart, windowEnd);
        const noveltyScore = computeNoveltyScore(vectors[i], windowVectors);
        rawScores.push(noveltyScore);
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 5: Convert to percentiles
    // ═══════════════════════════════════════════════════════════════════════════
    const percentiles = toPercentiles(rawScores);
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 6: Build output
    // ═══════════════════════════════════════════════════════════════════════════
    const results = events.map((event, i) => ({
        id: event.id,
        noveltyScore: rawScores[i],
        noveltyPercentile: percentiles[i],
        noveltyBand: assignBand(percentiles[i]),
    }));
    return {
        results,
        windowSize,
        computedAt: new Date().toISOString(),
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// SINGLE EVENT COMPUTATION (for probe integration)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Compute novelty for a single event against a baseline window.
 *
 * Use this when processing events incrementally (e.g., probe integration).
 *
 * IMPORTANT: IDF is built from baseline + target only, not future events.
 * This prevents information leakage while ensuring target terms are weighted.
 *
 * @param event - The event to compute novelty for
 * @param baseline - Recent events to compare against (ordered, oldest first)
 * @returns Novelty advisory for the single event
 */
function computeNovelty(event, baseline) {
    // ═══════════════════════════════════════════════════════════════════════════
    // GUARD: Insufficient baseline → return boring defaults
    // Philosophy: "If uncertain, return boring values."
    // ═══════════════════════════════════════════════════════════════════════════
    if (baseline.length < config_1.MIN_BASELINE_FOR_NOVELTY) {
        return {
            noveltyPercentile: 0.5,
            noveltyBand: 'mid',
        };
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // TOKENIZE
    // ═══════════════════════════════════════════════════════════════════════════
    const baselineTokens = baseline.map(e => tokenize(e.text));
    const targetTokens = tokenize(event.text);
    // ═══════════════════════════════════════════════════════════════════════════
    // BUILD IDF FROM BASELINE + TARGET ONLY
    //
    // IMPORTANT: We include the target in IDF computation so its terms are
    // weighted, but we do NOT include future events. This prevents information
    // leakage while ensuring target terms are properly scored.
    // ═══════════════════════════════════════════════════════════════════════════
    const idfModel = buildIdfModel([...baselineTokens, targetTokens]);
    // ═══════════════════════════════════════════════════════════════════════════
    // COMPUTE TF-IDF VECTORS
    // ═══════════════════════════════════════════════════════════════════════════
    const baselineVectors = baselineTokens.map(tokens => computeTfIdf(tokens, idfModel));
    const targetVector = computeTfIdf(targetTokens, idfModel);
    // ═══════════════════════════════════════════════════════════════════════════
    // COMPUTE RAW NOVELTY SCORE
    // ═══════════════════════════════════════════════════════════════════════════
    const noveltyScore = computeNoveltyScore(targetVector, baselineVectors);
    // ═══════════════════════════════════════════════════════════════════════════
    // COMPUTE PERCENTILE RELATIVE TO BASELINE SCORES
    //
    // Percentiles are relative within the current baseline window.
    // They are NOT global novelty measures.
    // ═══════════════════════════════════════════════════════════════════════════
    // Compute novelty scores for baseline events (for percentile ranking)
    const baselineScores = [];
    for (let i = 0; i < baselineVectors.length; i++) {
        // Each baseline event compared to events before it
        const priorVectors = baselineVectors.slice(0, i);
        if (priorVectors.length > 0) {
            baselineScores.push(computeNoveltyScore(baselineVectors[i], priorVectors));
        }
    }
    // Add target score and compute percentiles
    const allScores = [...baselineScores, noveltyScore];
    const percentiles = toPercentiles(allScores);
    const targetPercentile = percentiles[percentiles.length - 1];
    return {
        noveltyPercentile: targetPercentile,
        noveltyBand: assignBand(targetPercentile),
    };
}
/**
 * Get NoveltyAdvisory for an event, or undefined if disabled or insufficient data.
 *
 * This is the primary integration point for probe mode.
 *
 * @param event - The event to analyze
 * @param baseline - Recent OSINT events for comparison
 * @param enabled - Feature flag state
 * @returns NoveltyAdvisory or undefined
 */
function getNoveltyAdvisory(event, baseline, enabled) {
    if (!enabled) {
        return undefined;
    }
    // Insufficient baseline → don't compute
    // Return undefined so caller knows novelty wasn't computed
    if (baseline.length < config_1.MIN_BASELINE_FOR_NOVELTY) {
        return undefined;
    }
    return computeNovelty(event, baseline);
}
//# sourceMappingURL=computeNovelty.js.map