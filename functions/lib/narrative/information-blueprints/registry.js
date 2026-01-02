"use strict";
/**
 * INFORMATION BLUEPRINTS - REGISTRY
 *
 * Blueprint registry and accessor functions.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBlueprint = exports.INFORMATION_BLUEPRINTS_V2 = void 0;
exports.getBlueprintV2 = getBlueprintV2;
exports.getRequiredTasks = getRequiredTasks;
exports.getAllTasks = getAllTasks;
exports.createMarketContext = createMarketContext;
exports.getAllArtifacts = getAllArtifacts;
const context_utils_1 = require("./context-utils");
const blueprints_1 = require("./blueprints");
// ═══════════════════════════════════════════════════════════════════════════════
// BLUEPRINT REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════
exports.INFORMATION_BLUEPRINTS_V2 = {
    'CEASEFIRE_OR_TRUCE_PROCESS': blueprints_1.CEASEFIRE_BLUEPRINT,
    'MILITARY_OFFENSIVE': blueprints_1.MILITARY_OFFENSIVE_BLUEPRINT,
    'TERRITORIAL_CAPTURE': blueprints_1.TERRITORIAL_CAPTURE_BLUEPRINT,
    'SANCTIONS_POLICY': blueprints_1.SANCTIONS_POLICY_BLUEPRINT,
    'COUP_ATTEMPT': blueprints_1.COUP_ATTEMPT_BLUEPRINT,
    'COMMODITY_PRICE_MOVEMENT': blueprints_1.COMMODITY_PRICE_BLUEPRINT,
    'REGIME_CHANGE': blueprints_1.REGIME_CHANGE_BLUEPRINT,
    'HUMANITARIAN_CRISIS': blueprints_1.HUMANITARIAN_CRISIS_BLUEPRINT,
    'GENERAL_GEOPOLITICS': blueprints_1.GENERAL_GEOPOLITICS_BLUEPRINT
};
// ═══════════════════════════════════════════════════════════════════════════════
// ACCESSOR FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Get blueprint for event class
 */
function getBlueprintV2(eventClass) {
    return exports.INFORMATION_BLUEPRINTS_V2[eventClass] || blueprints_1.GENERAL_GEOPOLITICS_BLUEPRINT;
}
/**
 * Get required retrieval tasks for event class
 */
function getRequiredTasks(eventClass) {
    const blueprint = getBlueprintV2(eventClass);
    return blueprint.retrievalTasks.filter(t => t.required);
}
/**
 * Get all retrieval tasks for event class
 */
function getAllTasks(eventClass) {
    const blueprint = getBlueprintV2(eventClass);
    return blueprint.retrievalTasks;
}
/**
 * Create market context from basic inputs
 */
function createMarketContext(marketId, marketQuestion, region, eventClass) {
    return {
        marketId,
        marketQuestion,
        region,
        eventClass,
        country: (0, context_utils_1.inferCountry)(region),
        conflict: (0, context_utils_1.inferConflict)(region),
        actors: (0, context_utils_1.inferActors)(region)
    };
}
/** Helper to get all artifacts from blueprint */
function getAllArtifacts(blueprint) {
    return blueprint.retrievalTasks.map(t => t.artifactType);
}
// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════
/** @deprecated Use getBlueprintV2 instead */
exports.getBlueprint = getBlueprintV2;
//# sourceMappingURL=registry.js.map