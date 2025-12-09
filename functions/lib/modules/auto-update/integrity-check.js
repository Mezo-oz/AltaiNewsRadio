"use strict";
/**
 * Integrity & Consistency Check for Structured Intelligence Data
 * Validates all JSON files before deployment or auto-update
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
exports.runIntegrityCheck = runIntegrityCheck;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
// ============================================================================
// VALIDATION RULES
// ============================================================================
const REQUIRED_ACTOR_FIELDS = ['region', 'lastUpdated', 'leaders', 'elites', 'factions', 'institutions', 'externalActors'];
const REQUIRED_INDICATOR_SECTIONS = ['region', 'lastUpdated', 'political', 'economic', 'composite'];
const REQUIRED_TIMELINE_FIELDS = ['region', 'lastUpdated', 'events', 'upcomingEvents', 'periodicEvents'];
const REQUIRED_SCENARIO_FIELDS = ['region', 'lastUpdated', 'targetQuestion', 'baseCase', 'bullCaseDrivers', 'bearCaseDrivers', 'scenarioMatrix', 'weightedProbability'];
const VALID_INFLUENCE_LEVELS = ['paramount', 'very_high', 'high', 'medium_high', 'medium', 'low'];
const VALID_ACTOR_TYPES = ['individual', 'collective'];
const VALID_TRENDS = ['increasing', 'stable', 'declining', 'volatile', 'stable_high', 'stable_low', 'stalled'];
const VALID_IMPACTS = ['critical', 'high', 'medium_high', 'medium', 'low'];
// ============================================================================
// VALIDATION FUNCTIONS
// ============================================================================
function validateActors(data, filename) {
    const errors = [];
    const warnings = [];
    // Check required fields
    for (const field of REQUIRED_ACTOR_FIELDS) {
        if (!data[field]) {
            errors.push(`Missing required field: ${field}`);
        }
    }
    // Validate lastUpdated format
    if (data.lastUpdated && !/^\d{4}-\d{2}-\d{2}$/.test(data.lastUpdated)) {
        errors.push(`Invalid lastUpdated format: ${data.lastUpdated} (expected YYYY-MM-DD)`);
    }
    // Validate leaders array
    if (Array.isArray(data.leaders)) {
        data.leaders.forEach((leader, i) => {
            if (!leader.name)
                errors.push(`Leader ${i}: missing name`);
            if (!leader.role)
                errors.push(`Leader ${i}: missing role`);
            if (!leader.influence) {
                warnings.push(`Leader ${i} (${leader.name}): missing influence`);
            }
            else if (!VALID_INFLUENCE_LEVELS.includes(leader.influence)) {
                errors.push(`Leader ${i} (${leader.name}): invalid influence "${leader.influence}"`);
            }
            if (!leader.type) {
                warnings.push(`Leader ${i} (${leader.name}): missing type field (individual/collective)`);
            }
            else if (!VALID_ACTOR_TYPES.includes(leader.type)) {
                errors.push(`Leader ${i} (${leader.name}): invalid type "${leader.type}"`);
            }
        });
    }
    else if (data.leaders && typeof data.leaders === 'object') {
        errors.push('Leaders should be a flat array, not a nested object. Use "country" field for multi-country regions.');
    }
    // Validate elites array
    if (Array.isArray(data.elites)) {
        data.elites.forEach((elite, i) => {
            if (!elite.name)
                errors.push(`Elite ${i}: missing name`);
            if (!elite.role)
                errors.push(`Elite ${i}: missing role`);
            if (!elite.type) {
                warnings.push(`Elite ${i} (${elite.name}): missing type field`);
            }
        });
    }
    else if (data.elites && typeof data.elites === 'object') {
        errors.push('Elites should be a flat array, not a nested object');
    }
    // Validate factions
    if (Array.isArray(data.factions)) {
        data.factions.forEach((faction, i) => {
            if (!faction.name)
                errors.push(`Faction ${i}: missing name`);
            if (!faction.description)
                warnings.push(`Faction ${i}: missing description`);
        });
    }
    return {
        file: filename,
        valid: errors.length === 0,
        errors,
        warnings,
    };
}
function validateIndicators(data, filename) {
    const errors = [];
    const warnings = [];
    // Check required sections
    for (const section of REQUIRED_INDICATOR_SECTIONS) {
        if (!data[section]) {
            errors.push(`Missing required section: ${section}`);
        }
    }
    // Validate lastUpdated format
    if (data.lastUpdated && !/^\d{4}-\d{2}-\d{2}$/.test(data.lastUpdated)) {
        errors.push(`Invalid lastUpdated format: ${data.lastUpdated}`);
    }
    // Validate indicator values
    const sections = ['political', 'economic', 'military', 'security', 'composite'];
    for (const section of sections) {
        if (data[section] && typeof data[section] === 'object') {
            for (const [key, indicator] of Object.entries(data[section])) {
                if (typeof indicator === 'object') {
                    // Check score is 0-1
                    if (indicator.score !== undefined) {
                        if (typeof indicator.score !== 'number' || indicator.score < 0 || indicator.score > 1) {
                            errors.push(`${section}.${key}: score must be 0-1, got ${indicator.score}`);
                        }
                    }
                    else {
                        warnings.push(`${section}.${key}: missing score`);
                    }
                    // Check trend
                    if (indicator.trend && !VALID_TRENDS.includes(indicator.trend.toLowerCase().replace(/[^a-z_]/g, '_'))) {
                        warnings.push(`${section}.${key}: unusual trend value "${indicator.trend}"`);
                    }
                }
            }
        }
    }
    return {
        file: filename,
        valid: errors.length === 0,
        errors,
        warnings,
    };
}
function validateTimelines(data, filename) {
    const errors = [];
    const warnings = [];
    // Check required fields
    for (const field of REQUIRED_TIMELINE_FIELDS) {
        if (!data[field]) {
            errors.push(`Missing required field: ${field}`);
        }
    }
    // Validate events array
    if (Array.isArray(data.events)) {
        data.events.forEach((event, i) => {
            if (!event.date)
                errors.push(`Event ${i}: missing date`);
            if (!event.event)
                errors.push(`Event ${i}: missing event description`);
            if (event.impact && !VALID_IMPACTS.includes(event.impact)) {
                warnings.push(`Event ${i}: unusual impact value "${event.impact}"`);
            }
        });
        // Check chronological order
        for (let i = 1; i < data.events.length; i++) {
            if (data.events[i].date < data.events[i - 1].date) {
                warnings.push(`Events not in chronological order at index ${i}`);
                break;
            }
        }
    }
    // Validate upcoming events
    if (Array.isArray(data.upcomingEvents)) {
        const today = new Date().toISOString().split('T')[0];
        data.upcomingEvents.forEach((event, i) => {
            if (!event.date)
                errors.push(`Upcoming event ${i}: missing date`);
            if (!event.event)
                errors.push(`Upcoming event ${i}: missing event description`);
            if (event.date && event.date < today) {
                warnings.push(`Upcoming event "${event.event}" has past date: ${event.date}`);
            }
        });
    }
    return {
        file: filename,
        valid: errors.length === 0,
        errors,
        warnings,
    };
}
function validateScenarios(data, filename) {
    const errors = [];
    const warnings = [];
    // Check required fields
    for (const field of REQUIRED_SCENARIO_FIELDS) {
        if (!data[field]) {
            if (field === 'weightedProbability') {
                // Check for legacy names
                if (data.weightedStabilityScore || data.weightedStressScore || data.weightedEscalation) {
                    errors.push(`Use "weightedProbability" instead of legacy field names (weightedStabilityScore, weightedStressScore, etc.)`);
                }
                else {
                    errors.push(`Missing required field: ${field}`);
                }
            }
            else {
                errors.push(`Missing required field: ${field}`);
            }
        }
    }
    // Validate base case
    if (data.baseCase) {
        if (data.baseCase.probability === undefined)
            errors.push('baseCase: missing probability');
        if (!data.baseCase.description)
            warnings.push('baseCase: missing description');
        if (data.baseCase.probability !== undefined && (data.baseCase.probability < 0 || data.baseCase.probability > 1)) {
            errors.push(`baseCase: probability must be 0-1, got ${data.baseCase.probability}`);
        }
    }
    // Validate scenario matrix
    if (Array.isArray(data.scenarioMatrix)) {
        let totalProb = 0;
        data.scenarioMatrix.forEach((scenario, i) => {
            if (!scenario.scenario)
                errors.push(`Scenario ${i}: missing scenario name`);
            if (scenario.probability === undefined) {
                errors.push(`Scenario ${i}: missing probability`);
            }
            else {
                if (scenario.probability < 0 || scenario.probability > 1) {
                    errors.push(`Scenario ${i}: probability must be 0-1, got ${scenario.probability}`);
                }
                totalProb += scenario.probability;
            }
            if (!scenario.description)
                warnings.push(`Scenario ${i}: missing description`);
            // Check for consistent score field naming
            if (scenario.systemStressScore !== undefined) {
                errors.push(`Scenario ${i}: use "stabilityScore" instead of "systemStressScore"`);
            }
        });
        // Check probabilities sum to ~1
        if (Math.abs(totalProb - 1.0) > 0.05) {
            warnings.push(`Scenario probabilities sum to ${totalProb.toFixed(2)}, expected ~1.0`);
        }
    }
    // Validate weighted probability structure
    if (data.weightedProbability) {
        if (!data.weightedProbability.calculation)
            warnings.push('weightedProbability: missing calculation');
        if (data.weightedProbability.result === undefined)
            errors.push('weightedProbability: missing result');
        if (!data.weightedProbability.explanation)
            warnings.push('weightedProbability: missing explanation');
    }
    return {
        file: filename,
        valid: errors.length === 0,
        errors,
        warnings,
    };
}
function validateOrganization(data, filename) {
    const errors = [];
    const warnings = [];
    if (!data.organization)
        errors.push('Missing organization name');
    if (!data.lastUpdated)
        errors.push('Missing lastUpdated');
    if (!data.identity)
        errors.push('Missing identity section');
    if (!data.leadership)
        errors.push('Missing leadership section');
    // Validate lastUpdated format
    if (data.lastUpdated && !/^\d{4}-\d{2}-\d{2}$/.test(data.lastUpdated)) {
        errors.push(`Invalid lastUpdated format: ${data.lastUpdated}`);
    }
    return {
        file: filename,
        valid: errors.length === 0,
        errors,
        warnings,
    };
}
// ============================================================================
// MAIN INTEGRITY CHECK
// ============================================================================
function runIntegrityCheck(dataBasePath) {
    const results = [];
    const summary = {
        actors: { valid: 0, invalid: 0 },
        indicators: { valid: 0, invalid: 0 },
        timelines: { valid: 0, invalid: 0 },
        scenarios: { valid: 0, invalid: 0 },
        organizations: { valid: 0, invalid: 0 },
    };
    // Validate actors
    const actorsPath = path.join(dataBasePath, 'actors');
    if (fs.existsSync(actorsPath)) {
        for (const file of fs.readdirSync(actorsPath).filter(f => f.endsWith('.json'))) {
            const data = JSON.parse(fs.readFileSync(path.join(actorsPath, file), 'utf-8'));
            const result = validateActors(data, `actors/${file}`);
            results.push(result);
            if (result.valid)
                summary.actors.valid++;
            else
                summary.actors.invalid++;
        }
    }
    // Validate indicators
    const indicatorsPath = path.join(dataBasePath, 'indicators');
    if (fs.existsSync(indicatorsPath)) {
        for (const file of fs.readdirSync(indicatorsPath).filter(f => f.endsWith('.json'))) {
            const data = JSON.parse(fs.readFileSync(path.join(indicatorsPath, file), 'utf-8'));
            const result = validateIndicators(data, `indicators/${file}`);
            results.push(result);
            if (result.valid)
                summary.indicators.valid++;
            else
                summary.indicators.invalid++;
        }
    }
    // Validate timelines
    const timelinesPath = path.join(dataBasePath, 'timelines');
    if (fs.existsSync(timelinesPath)) {
        for (const file of fs.readdirSync(timelinesPath).filter(f => f.endsWith('.json'))) {
            const data = JSON.parse(fs.readFileSync(path.join(timelinesPath, file), 'utf-8'));
            const result = validateTimelines(data, `timelines/${file}`);
            results.push(result);
            if (result.valid)
                summary.timelines.valid++;
            else
                summary.timelines.invalid++;
        }
    }
    // Validate scenarios
    const scenariosPath = path.join(dataBasePath, 'scenarios');
    if (fs.existsSync(scenariosPath)) {
        for (const file of fs.readdirSync(scenariosPath).filter(f => f.endsWith('.json'))) {
            const data = JSON.parse(fs.readFileSync(path.join(scenariosPath, file), 'utf-8'));
            const result = validateScenarios(data, `scenarios/${file}`);
            results.push(result);
            if (result.valid)
                summary.scenarios.valid++;
            else
                summary.scenarios.invalid++;
        }
    }
    // Validate organizations
    const orgsPath = path.join(dataBasePath, 'organizations');
    if (fs.existsSync(orgsPath)) {
        for (const file of fs.readdirSync(orgsPath).filter(f => f.endsWith('.json'))) {
            const data = JSON.parse(fs.readFileSync(path.join(orgsPath, file), 'utf-8'));
            const result = validateOrganization(data, `organizations/${file}`);
            results.push(result);
            if (result.valid)
                summary.organizations.valid++;
            else
                summary.organizations.invalid++;
        }
    }
    const validFiles = results.filter(r => r.valid).length;
    const invalidFiles = results.filter(r => !r.valid).length;
    const totalErrors = results.reduce((sum, r) => sum + r.errors.length, 0);
    const totalWarnings = results.reduce((sum, r) => sum + r.warnings.length, 0);
    return {
        timestamp: new Date().toISOString(),
        overallValid: invalidFiles === 0,
        totalFiles: results.length,
        validFiles,
        invalidFiles,
        totalErrors,
        totalWarnings,
        results,
        summary,
    };
}
// ============================================================================
// CLI RUNNER
// ============================================================================
if (require.main === module) {
    const dataPath = process.argv[2] || '/home/claude/anrtestproject/functions/src/data';
    const report = runIntegrityCheck(dataPath);
    console.log('\n========================================');
    console.log('  INTEGRITY CHECK REPORT');
    console.log('========================================\n');
    console.log(`Timestamp: ${report.timestamp}`);
    console.log(`Total Files: ${report.totalFiles}`);
    console.log(`Valid: ${report.validFiles} | Invalid: ${report.invalidFiles}`);
    console.log(`Errors: ${report.totalErrors} | Warnings: ${report.totalWarnings}`);
    console.log('');
    console.log('SUMMARY BY TYPE:');
    console.log(`  Actors:        ${report.summary.actors.valid} valid, ${report.summary.actors.invalid} invalid`);
    console.log(`  Indicators:    ${report.summary.indicators.valid} valid, ${report.summary.indicators.invalid} invalid`);
    console.log(`  Timelines:     ${report.summary.timelines.valid} valid, ${report.summary.timelines.invalid} invalid`);
    console.log(`  Scenarios:     ${report.summary.scenarios.valid} valid, ${report.summary.scenarios.invalid} invalid`);
    console.log(`  Organizations: ${report.summary.organizations.valid} valid, ${report.summary.organizations.invalid} invalid`);
    console.log('');
    // Show errors
    const filesWithErrors = report.results.filter(r => r.errors.length > 0);
    if (filesWithErrors.length > 0) {
        console.log('ERRORS:');
        for (const result of filesWithErrors) {
            console.log(`\n  ${result.file}:`);
            for (const error of result.errors) {
                console.log(`    ❌ ${error}`);
            }
        }
    }
    // Show warnings
    const filesWithWarnings = report.results.filter(r => r.warnings.length > 0);
    if (filesWithWarnings.length > 0) {
        console.log('\nWARNINGS:');
        for (const result of filesWithWarnings) {
            console.log(`\n  ${result.file}:`);
            for (const warning of result.warnings) {
                console.log(`    ⚠️  ${warning}`);
            }
        }
    }
    console.log('\n========================================');
    if (report.overallValid) {
        console.log('  ✅ ALL FILES VALID - READY TO DEPLOY');
    }
    else {
        console.log('  ❌ VALIDATION FAILED - FIX ERRORS BEFORE DEPLOY');
    }
    console.log('========================================\n');
    process.exit(report.overallValid ? 0 : 1);
}
//# sourceMappingURL=integrity-check.js.map