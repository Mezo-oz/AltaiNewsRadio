"use strict";
/**
 * Structured Intelligence Data Loader
 *
 * Loads and formats actors, indicators, timelines, and scenarios
 * for injection into deep assessment prompts.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadActors = loadActors;
exports.loadIndicators = loadIndicators;
exports.loadTimeline = loadTimeline;
exports.loadScenarios = loadScenarios;
exports.formatActorsForPrompt = formatActorsForPrompt;
exports.formatIndicatorsForPrompt = formatIndicatorsForPrompt;
exports.formatTimelineForPrompt = formatTimelineForPrompt;
exports.formatScenariosForPrompt = formatScenariosForPrompt;
exports.loadStructuredIntelligence = loadStructuredIntelligence;
const firebase_functions_1 = require("firebase-functions");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
// ============================================================
// DATA LOADING
// ============================================================
const DATA_DIR = path.join(__dirname, '..', 'data');
function loadJsonFile(filePath) {
    try {
        if (fs.existsSync(filePath)) {
            const content = fs.readFileSync(filePath, 'utf-8');
            return JSON.parse(content);
        }
    }
    catch (error) {
        firebase_functions_1.logger.warn(`Failed to load ${filePath}:`, error);
    }
    return null;
}
function loadActors(region) {
    const filePath = path.join(DATA_DIR, 'actors', `${region}.json`);
    return loadJsonFile(filePath);
}
function loadIndicators(region) {
    const filePath = path.join(DATA_DIR, 'indicators', `${region}.json`);
    return loadJsonFile(filePath);
}
function loadTimeline(region) {
    const filePath = path.join(DATA_DIR, 'timelines', `${region}.json`);
    return loadJsonFile(filePath);
}
function loadScenarios(region) {
    const filePath = path.join(DATA_DIR, 'scenarios', `${region}.json`);
    return loadJsonFile(filePath);
}
// ============================================================
// PROMPT FORMATTING
// ============================================================
function formatActorsForPrompt(actors) {
    var _a, _b, _c, _d, _e;
    if (!actors)
        return 'No structured actor data available.';
    const lines = [];
    // Leaders
    if ((_a = actors.leaders) === null || _a === void 0 ? void 0 : _a.length) {
        lines.push('LEADERS:');
        actors.leaders.forEach(a => {
            lines.push(`  • ${a.name} - ${a.role} (${a.faction || 'N/A'}, ${a.influence} influence)`);
        });
    }
    // Key Elites
    if ((_b = actors.elites) === null || _b === void 0 ? void 0 : _b.length) {
        lines.push('\nKEY ELITES:');
        actors.elites.slice(0, 10).forEach(a => {
            const status = a.status ? `, ${a.status}` : '';
            lines.push(`  • ${a.name} - ${a.role} (${a.faction || 'N/A'}${status})`);
        });
    }
    // Factions
    if ((_c = actors.factions) === null || _c === void 0 ? void 0 : _c.length) {
        lines.push('\nFACTIONS:');
        actors.factions.forEach(f => {
            lines.push(`  • ${f.name} (${f.influence}): ${f.description}`);
            lines.push(`    Key members: ${f.keyMembers.join(', ')}`);
        });
    }
    // Institutions
    if ((_d = actors.institutions) === null || _d === void 0 ? void 0 : _d.length) {
        lines.push('\nINSTITUTIONS:');
        actors.institutions.forEach(i => {
            lines.push(`  • ${i.name} (${i.fullName}) - Head: ${i.head}`);
        });
    }
    // External Actors (if relevant)
    if ((_e = actors.externalActors) === null || _e === void 0 ? void 0 : _e.length) {
        lines.push('\nEXTERNAL ACTORS:');
        actors.externalActors.slice(0, 5).forEach(a => {
            lines.push(`  • ${a.name} (${a.country}): ${a.relevance}`);
        });
    }
    lines.push('\n⚠️ ONLY reference actors from this list. Do not invent or include others.');
    return lines.join('\n');
}
function formatIndicatorsForPrompt(indicators) {
    if (!indicators)
        return 'No structured indicator data available.';
    const lines = [];
    const trendIcon = (t) => t === 'increasing' ? '↑' : t === 'decreasing' ? '↓' : t === 'volatile' ? '~' : '→';
    // Political
    if (indicators.political) {
        lines.push('POLITICAL:');
        Object.entries(indicators.political).forEach(([key, ind]) => {
            const name = key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
            lines.push(`  • ${name}: ${Math.round(ind.score * 100)}% ${trendIcon(ind.trend)}`);
        });
    }
    // Economic
    if (indicators.economic) {
        lines.push('\nECONOMIC:');
        Object.entries(indicators.economic).forEach(([key, ind]) => {
            const name = key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
            lines.push(`  • ${name}: ${Math.round(ind.score * 100)}% ${trendIcon(ind.trend)}`);
        });
    }
    // Military
    if (indicators.military) {
        lines.push('\nMILITARY:');
        Object.entries(indicators.military).forEach(([key, ind]) => {
            const name = key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
            lines.push(`  • ${name}: ${Math.round(ind.score * 100)}% ${trendIcon(ind.trend)}`);
        });
    }
    // Security
    if (indicators.security) {
        lines.push('\nSECURITY:');
        Object.entries(indicators.security).forEach(([key, ind]) => {
            const name = key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
            lines.push(`  • ${name}: ${Math.round(ind.score * 100)}% ${trendIcon(ind.trend)}`);
        });
    }
    // Composite scores
    if (indicators.composite) {
        lines.push('\nCOMPOSITE SCORES:');
        Object.entries(indicators.composite).forEach(([key, ind]) => {
            const name = key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
            const timeframe = ind.timeframe ? ` (${ind.timeframe})` : '';
            lines.push(`  ★ ${name}${timeframe}: ${Math.round(ind.score * 100)}%`);
        });
    }
    lines.push(`\nData as of: ${indicators.lastUpdated}`);
    return lines.join('\n');
}
function formatTimelineForPrompt(timeline) {
    var _a, _b;
    if (!timeline)
        return 'No structured timeline data available.';
    const lines = [];
    const impactIcon = (i) => i === 'critical' ? '🔴' : i === 'high' ? '🟠' : i === 'medium' ? '🟡' : '⚪';
    // Past events (most recent first, limit to 15)
    if ((_a = timeline.events) === null || _a === void 0 ? void 0 : _a.length) {
        lines.push('KEY EVENTS:');
        const sortedEvents = [...timeline.events]
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .slice(0, 15);
        sortedEvents.forEach(e => {
            const ongoing = e.ongoing ? ' [ONGOING]' : '';
            lines.push(`  ${impactIcon(e.impact)} ${e.date}: ${e.event}${ongoing}`);
            if (e.outcome) {
                lines.push(`     → ${e.outcome}`);
            }
        });
    }
    // Upcoming events
    if ((_b = timeline.upcomingEvents) === null || _b === void 0 ? void 0 : _b.length) {
        lines.push('\nUPCOMING:');
        timeline.upcomingEvents.slice(0, 5).forEach(e => {
            lines.push(`  📅 ${e.date}: ${e.event}`);
            if (e.significance) {
                lines.push(`     → ${e.significance}`);
            }
        });
    }
    return lines.join('\n');
}
function formatScenariosForPrompt(scenarios) {
    var _a, _b, _c, _d, _e;
    if (!scenarios)
        return 'No structured scenario data available.';
    const lines = [];
    // Baseline
    lines.push(`BASELINE PROBABILITY: ${Math.round(scenarios.baseCase.probability * 100)}%`);
    lines.push(`Description: ${scenarios.baseCase.description}`);
    // Bull case drivers
    if ((_b = (_a = scenarios.bullCaseDrivers) === null || _a === void 0 ? void 0 : _a.drivers) === null || _b === void 0 ? void 0 : _b.length) {
        lines.push('\nBULL CASE DRIVERS (would INCREASE probability):');
        scenarios.bullCaseDrivers.drivers.forEach(d => {
            lines.push(`  📈 ${d.name}`);
            lines.push(`     Current P: ${Math.round(d.currentProbability * 100)}% | Impact: ${d.impactIfOccurs}`);
            lines.push(`     Triggers: ${d.triggerEvents.slice(0, 2).join('; ')}`);
        });
        lines.push(`  Combined bull case: ${Math.round(scenarios.bullCaseDrivers.combinedBullProbability * 100)}%`);
    }
    // Bear case drivers
    if ((_d = (_c = scenarios.bearCaseDrivers) === null || _c === void 0 ? void 0 : _c.drivers) === null || _d === void 0 ? void 0 : _d.length) {
        lines.push('\nBEAR CASE DRIVERS (would DECREASE probability):');
        scenarios.bearCaseDrivers.drivers.slice(0, 4).forEach(d => {
            lines.push(`  📉 ${d.name}`);
            lines.push(`     Current P: ${Math.round(d.currentProbability * 100)}% | Impact: ${d.impactIfOccurs}`);
        });
        lines.push(`  Combined bear case: ${Math.round(scenarios.bearCaseDrivers.combinedBearProbability * 100)}%`);
    }
    // Scenario matrix
    if ((_e = scenarios.scenarioMatrix) === null || _e === void 0 ? void 0 : _e.length) {
        lines.push('\nSCENARIO MATRIX:');
        scenarios.scenarioMatrix.forEach(s => {
            lines.push(`  • ${s.scenario} (${Math.round(s.probability * 100)}%): Removal P = ${Math.round(s.putinRemovalProb * 100)}%`);
        });
    }
    // Weighted result
    if (scenarios.weightedProbability) {
        lines.push(`\n★ WEIGHTED PROBABILITY: ${Math.round(scenarios.weightedProbability.result * 100)}%`);
        lines.push(`  ${scenarios.weightedProbability.explanation}`);
    }
    lines.push('\nJustify any deviation from weighted baseline.');
    return lines.join('\n');
}
function loadStructuredIntelligence(region) {
    const actors = loadActors(region);
    const indicators = loadIndicators(region);
    const timeline = loadTimeline(region);
    const scenarios = loadScenarios(region);
    return {
        actors,
        indicators,
        timeline,
        scenarios,
        formatted: {
            actors: formatActorsForPrompt(actors),
            indicators: formatIndicatorsForPrompt(indicators),
            timeline: formatTimelineForPrompt(timeline),
            scenarios: formatScenariosForPrompt(scenarios)
        }
    };
}
// ============================================================
// EXPORTS
// ============================================================
exports.default = {
    loadActors,
    loadIndicators,
    loadTimeline,
    loadScenarios,
    loadStructuredIntelligence,
    formatActorsForPrompt,
    formatIndicatorsForPrompt,
    formatTimelineForPrompt,
    formatScenariosForPrompt
};
//# sourceMappingURL=structured-intel.js.map