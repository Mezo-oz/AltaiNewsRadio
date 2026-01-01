/**
 * EVENT CLASSIFIER
 *
 * Deterministic classification of market questions into event classes.
 * Event class determines which information blueprint is applied.
 *
 * This classification is READ-ONLY context - it never influences probability.
 *
 * @version 1.0
 */
export type NarrativeEventClass = 'CEASEFIRE_OR_TRUCE_PROCESS' | 'MILITARY_OFFENSIVE' | 'TERRITORIAL_CAPTURE' | 'SIEGE_ENCIRCLEMENT' | 'GREAT_POWER_CONFLICT' | 'NUCLEAR_ESCALATION' | 'PROXY_WAR_DYNAMICS' | 'INSURGENCY_COUNTERINSURGENCY' | 'LEADERSHIP_SURVIVAL_AUTOCRAT' | 'LEADERSHIP_SURVIVAL_DEMOCRACY' | 'REGIME_CHANGE' | 'COUP_ATTEMPT' | 'ELECTION_OUTCOME' | 'CONSTITUTIONAL_CRISIS' | 'ALLIANCE_MEMBERSHIP' | 'TREATY_AGREEMENT' | 'SANCTIONS_POLICY' | 'DIPLOMATIC_RECOGNITION' | 'MEDIATION_PROCESS' | 'COMMODITY_PRICE_MOVEMENT' | 'CURRENCY_CRISIS' | 'TRADE_POLICY' | 'ECONOMIC_SANCTIONS_IMPACT' | 'TERRORIST_ATTACK' | 'HOSTAGE_SITUATION' | 'ASSASSINATION_ATTEMPT' | 'HUMANITARIAN_CRISIS' | 'MASS_MIGRATION' | 'CIVIL_UNREST' | 'GENERAL_GEOPOLITICS';
export interface ClassificationResult {
    eventClass: NarrativeEventClass;
    confidence: 'HIGH' | 'MEDIUM' | 'LOW';
    matchedPatterns: string[];
    matchedKeywords: string[];
}
/**
 * Classify a market question into an event class.
 * This is DETERMINISTIC - no LLM involvement.
 */
export declare function classifyMarketEvent(question: string): ClassificationResult;
/**
 * Map epistemic event class to narrative event class
 */
export declare function mapEpistemicToNarrativeClass(epistemicClass: string): NarrativeEventClass;
//# sourceMappingURL=event-classifier.d.ts.map