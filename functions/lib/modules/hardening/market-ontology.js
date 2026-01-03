"use strict";
/**
 * Market Ontology & Classification
 *
 * Formalizes market types into a MarketClass enum and provides
 * deterministic classification based on keyword/regex rules.
 *
 * Used for:
 * - Selecting negative indicator templates
 * - Selecting consistency rules
 * - Audit tags and filtering
 *
 * INVARIANT: Classification is deterministic (keyword/regex only)
 * INVARIANT: No ML, no embeddings, no learning
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLASSIFICATION_RULES = void 0;
exports.classifyMarket = classifyMarket;
exports.getMarketClassDisplayName = getMarketClassDisplayName;
exports.isConflictClass = isConflictClass;
exports.isStabilityClass = isStabilityClass;
exports.getRelatedClasses = getRelatedClasses;
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// CLASSIFICATION RULES (Deterministic)
// ============================================================
const CLASSIFICATION_RULES = [
    // ═══════════════════════════════════════════════════════════
    // LEADERSHIP CHANGE
    // ═══════════════════════════════════════════════════════════
    {
        id: 'LEAD_POWER_CHANGE',
        class: 'leadership_change',
        patterns: [
            /\b(putin|xi|kim|khamenei|assad|maduro|erdogan)\b.*\b(power|office|leader|president|rule)\b/i,
            /\b(remain|stay|leave|lose|retain)\b.*\b(power|office|presidency)\b/i,
        ],
        weight: 0.95
    },
    {
        id: 'LEAD_REGIME_CHANGE',
        class: 'leadership_change',
        patterns: [
            /\bregime\s*(change|collapse|fall|transition)\b/i,
            /\b(overthrow|oust|depose|topple)\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'LEAD_SUCCESSION',
        class: 'leadership_change',
        patterns: [
            /\bsuccession\b/i,
            /\bsuccessor\b/i,
            /\b(next|new)\s*(leader|president|ruler)\b/i,
        ],
        weight: 0.85
    },
    {
        id: 'LEAD_COUP',
        class: 'leadership_change',
        patterns: [
            /\bcoup\b/i,
            /\bmilitary\s*takeover\b/i,
            /\bseize\s*power\b/i,
        ],
        weight: 0.95
    },
    {
        id: 'LEAD_DEATH_RESIGN',
        class: 'leadership_change',
        patterns: [
            /\b(die|death|dead|resign|step\s*down)\b.*\b(president|leader|putin|xi)\b/i,
            /\b(president|leader|putin|xi)\b.*\b(die|death|dead|resign|step\s*down)\b/i,
        ],
        weight: 0.9
    },
    // ═══════════════════════════════════════════════════════════
    // MILITARY ESCALATION
    // ═══════════════════════════════════════════════════════════
    {
        id: 'MIL_OFFENSIVE',
        class: 'military_escalation',
        patterns: [
            /\b(offensive|attack|invade|invasion|strike)\b/i,
            /\b(launch|conduct|begin)\s*(attack|offensive|operation)\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'MIL_ESCALATE',
        class: 'military_escalation',
        patterns: [
            /\bescalat(e|ion)\b/i,
            /\bwiden(ing)?\s*(war|conflict)\b/i,
            /\bspread\s*to\b/i,
        ],
        weight: 0.85
    },
    {
        id: 'MIL_NUCLEAR',
        class: 'military_escalation',
        patterns: [
            /\bnuclear\s*(weapon|strike|attack|use)\b/i,
            /\btactical\s*nuke\b/i,
        ],
        weight: 0.95
    },
    {
        id: 'MIL_NATO_ARTICLE5',
        class: 'military_escalation',
        patterns: [
            /\barticle\s*5\b/i,
            /\bnato\s*(invoke|trigger|activate)\b/i,
            /\bdirect\s*(conflict|war)\s*with\s*(russia|china|iran)\b/i,
        ],
        weight: 0.95
    },
    {
        id: 'MIL_MOBILIZATION',
        class: 'military_escalation',
        patterns: [
            /\b(full|general|partial)\s*mobilization\b/i,
            /\bconscription\b/i,
            /\bdraft\b.*\b(military|army|soldiers)\b/i,
        ],
        weight: 0.85
    },
    // ═══════════════════════════════════════════════════════════
    // CEASEFIRE
    // ═══════════════════════════════════════════════════════════
    {
        id: 'CEASE_DIRECT',
        class: 'ceasefire',
        patterns: [
            /\bceasefire\b/i,
            /\bcease[- ]?fire\b/i,
            /\barmistice\b/i,
            /\btruce\b/i,
        ],
        weight: 0.95
    },
    {
        id: 'CEASE_PEACE',
        class: 'ceasefire',
        patterns: [
            /\bpeace\s*(deal|agreement|treaty|accord)\b/i,
            /\bend\s*(of\s*)?(the\s*)?(war|conflict|fighting|hostilities)\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'CEASE_NEGOTIATE',
        class: 'ceasefire',
        patterns: [
            /\bpeace\s*(talks|negotiations|process)\b/i,
            /\bnegotiat(e|ion|ed)\s*(peace|end|settlement)\b/i,
        ],
        weight: 0.75
    },
    // ═══════════════════════════════════════════════════════════
    // TERRITORIAL CONTROL
    // ═══════════════════════════════════════════════════════════
    {
        id: 'TERR_CAPTURE',
        class: 'territorial_control',
        patterns: [
            /\b(capture|seize|take|fall)\b.*\b(city|town|region|territory|oblast)\b/i,
            /\b(kherson|bakhmut|mariupol|avdiivka|zaporizhzhia|crimea|donbas|kharkiv)\b.*\b(fall|capture|control)\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'TERR_CONTROL',
        class: 'territorial_control',
        patterns: [
            /\bcontrol\s*(of|over)\b.*\b(city|region|territory|border)\b/i,
            /\b(russian|ukrainian|israeli)\s*control\b/i,
        ],
        weight: 0.85
    },
    {
        id: 'TERR_ANNEX',
        class: 'territorial_control',
        patterns: [
            /\bannex(ation)?\b/i,
            /\brecognize\s*(independence|sovereignty)\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'TERR_WITHDRAW',
        class: 'territorial_control',
        patterns: [
            /\bwithdraw(al)?\s*(from|of)\b/i,
            /\bretreat\s*from\b/i,
            /\bpull\s*(out|back)\b/i,
        ],
        weight: 0.85
    },
    // ═══════════════════════════════════════════════════════════
    // SANCTIONS
    // ═══════════════════════════════════════════════════════════
    {
        id: 'SANC_IMPOSE',
        class: 'sanctions',
        patterns: [
            /\bsanction(s|ed)?\b/i,
            /\bembargo\b/i,
            /\b(asset|account)\s*(freeze|seizure)\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'SANC_LIFT',
        class: 'sanctions',
        patterns: [
            /\b(lift|remove|ease|relax)\s*sanctions\b/i,
            /\bsanctions\s*(relief|lifted|removed)\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'SANC_TRADE',
        class: 'sanctions',
        patterns: [
            /\btrade\s*(ban|restriction|war)\b/i,
            /\btariff(s)?\b.*\b(impose|increase|raise)\b/i,
        ],
        weight: 0.8
    },
    // ═══════════════════════════════════════════════════════════
    // DIPLOMACY
    // ═══════════════════════════════════════════════════════════
    {
        id: 'DIPL_SUMMIT',
        class: 'diplomacy',
        patterns: [
            /\bsummit\b/i,
            /\b(bilateral|trilateral)\s*(meeting|talks)\b/i,
            /\b(meet|meeting)\s*with\s*(putin|xi|biden|trump)\b/i,
        ],
        weight: 0.85
    },
    {
        id: 'DIPL_TREATY',
        class: 'diplomacy',
        patterns: [
            /\b(sign|agree|ratify)\s*(treaty|agreement|deal|pact)\b/i,
            /\bdiplomatic\s*(breakthrough|progress|resolution)\b/i,
        ],
        weight: 0.85
    },
    {
        id: 'DIPL_RECOGNIZE',
        class: 'diplomacy',
        patterns: [
            /\b(diplomatic|formal)\s*recognition\b/i,
            /\bnormalize\s*relations\b/i,
            /\bestablish\s*(diplomatic\s*)?relations\b/i,
        ],
        weight: 0.8
    },
    {
        id: 'DIPL_JOIN_ORG',
        class: 'diplomacy',
        patterns: [
            /\bjoin\s*(nato|eu|brics|un|who)\b/i,
            /\b(nato|eu)\s*(membership|accession|expansion)\b/i,
        ],
        weight: 0.85
    },
    // ═══════════════════════════════════════════════════════════
    // ECONOMIC SHOCK
    // ═══════════════════════════════════════════════════════════
    {
        id: 'ECON_CRISIS',
        class: 'economic_shock',
        patterns: [
            /\b(economic|financial)\s*(crisis|collapse|crash)\b/i,
            /\bdefault\s*(on\s*debt)?\b/i,
            /\bhyperinflation\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'ECON_CURRENCY',
        class: 'economic_shock',
        patterns: [
            /\b(ruble|yuan|hryvnia)\s*(collapse|crash|plunge)\b/i,
            /\bcurrency\s*(crisis|devaluation)\b/i,
        ],
        weight: 0.85
    },
    {
        id: 'ECON_ENERGY',
        class: 'economic_shock',
        patterns: [
            /\b(oil|gas|energy)\s*(crisis|shock|embargo)\b/i,
            /\b(nord\s*stream|pipeline)\s*(shutdown|cut|sabotage)\b/i,
        ],
        weight: 0.85
    },
    // ═══════════════════════════════════════════════════════════
    // INTERNAL UNREST
    // ═══════════════════════════════════════════════════════════
    {
        id: 'UNREST_PROTEST',
        class: 'internal_unrest',
        patterns: [
            /\b(mass\s*)?(protest|demonstration|uprising|revolt)\b/i,
            /\b(civil\s*)?unrest\b/i,
            /\briot(s|ing)?\b/i,
        ],
        weight: 0.85
    },
    {
        id: 'UNREST_MUTINY',
        class: 'internal_unrest',
        patterns: [
            /\bmutiny\b/i,
            /\b(military|army)\s*rebellion\b/i,
            /\bprigozhin\s*march\b/i,
        ],
        weight: 0.9
    },
    {
        id: 'UNREST_CRACKDOWN',
        class: 'internal_unrest',
        patterns: [
            /\bcrackdown\b/i,
            /\bmartial\s*law\b/i,
            /\b(suppress|suppression)\s*(protest|dissent)\b/i,
        ],
        weight: 0.8
    },
];
exports.CLASSIFICATION_RULES = CLASSIFICATION_RULES;
// ============================================================
// CLASSIFICATION LOGIC
// ============================================================
/**
 * Classify a market question into a MarketClass.
 *
 * INVARIANT: Deterministic keyword/regex rules only
 * INVARIANT: No ML, no embeddings
 */
function classifyMarket(question, market) {
    const timestamp = Date.now();
    const matchedRules = [];
    const classScores = new Map();
    // Initialize all classes with 0
    const allClasses = [
        'leadership_change', 'military_escalation', 'ceasefire',
        'territorial_control', 'sanctions', 'diplomacy',
        'economic_shock', 'internal_unrest', 'other'
    ];
    for (const cls of allClasses) {
        classScores.set(cls, 0);
    }
    // Run all rules
    for (const rule of CLASSIFICATION_RULES) {
        for (const pattern of rule.patterns) {
            if (pattern.test(question)) {
                matchedRules.push(rule.id);
                const currentScore = classScores.get(rule.class) || 0;
                classScores.set(rule.class, Math.max(currentScore, rule.weight));
                break; // Only count each rule once
            }
        }
    }
    // Find highest scoring class
    let bestClass = 'other';
    let bestScore = 0;
    for (const [cls, score] of classScores.entries()) {
        if (score > bestScore) {
            bestScore = score;
            bestClass = cls;
        }
    }
    // Calculate confidence
    let confidence;
    if (matchedRules.length === 0) {
        confidence = 0.3; // Fallback to 'other'
        bestClass = 'other';
    }
    else if (bestScore >= 0.9) {
        confidence = 0.9;
    }
    else if (bestScore >= 0.8) {
        confidence = 0.75;
    }
    else if (bestScore >= 0.7) {
        confidence = 0.6;
    }
    else {
        confidence = 0.5;
    }
    // Log classification
    firebase_functions_1.logger.info('[MarketOntology] Classified market', {
        question: question.substring(0, 100),
        marketClass: bestClass,
        confidence,
        matchedRules,
        region: market === null || market === void 0 ? void 0 : market.region
    });
    return {
        marketClass: bestClass,
        confidence,
        matchedRules,
        timestamp
    };
}
/**
 * Get the display name for a market class.
 */
function getMarketClassDisplayName(marketClass) {
    const displayNames = {
        leadership_change: 'Leadership Change',
        military_escalation: 'Military Escalation',
        ceasefire: 'Ceasefire / Peace',
        territorial_control: 'Territorial Control',
        sanctions: 'Sanctions',
        diplomacy: 'Diplomacy',
        economic_shock: 'Economic Shock',
        internal_unrest: 'Internal Unrest',
        other: 'Other'
    };
    return displayNames[marketClass];
}
/**
 * Check if a market class indicates potential conflict/instability.
 */
function isConflictClass(marketClass) {
    return ['military_escalation', 'territorial_control', 'internal_unrest'].includes(marketClass);
}
/**
 * Check if a market class indicates potential stability/de-escalation.
 */
function isStabilityClass(marketClass) {
    return ['ceasefire', 'diplomacy'].includes(marketClass);
}
/**
 * Get related market classes that often appear together.
 */
function getRelatedClasses(marketClass) {
    const relations = {
        leadership_change: ['internal_unrest', 'military_escalation'],
        military_escalation: ['territorial_control', 'sanctions'],
        ceasefire: ['diplomacy', 'territorial_control'],
        territorial_control: ['military_escalation', 'ceasefire'],
        sanctions: ['diplomacy', 'economic_shock'],
        diplomacy: ['ceasefire', 'sanctions'],
        economic_shock: ['sanctions', 'internal_unrest'],
        internal_unrest: ['leadership_change', 'economic_shock'],
        other: []
    };
    return relations[marketClass];
}
//# sourceMappingURL=market-ontology.js.map