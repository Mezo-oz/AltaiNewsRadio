/**
 * Structured Intelligence Data Loader
 * 
 * Loads and formats actors, indicators, timelines, and scenarios
 * for injection into deep assessment prompts.
 */

import { logger } from 'firebase-functions';
import * as fs from 'fs';
import * as path from 'path';

// ============================================================
// TYPES
// ============================================================

export interface Actor {
  name: string;
  role: string;
  faction?: string;
  influence: 'supreme' | 'very_high' | 'high' | 'moderate' | 'low' | 'diminished';
  status?: string;
  loyaltyToPutin?: string;
  notes?: string;
}

export interface Faction {
  name: string;
  description: string;
  keyMembers: string[];
  influence: string;
  stance: string;
}

export interface Institution {
  name: string;
  fullName: string;
  role: string;
  head: string;
  influence: string;
  notes?: string;
}

export interface ActorData {
  region: string;
  lastUpdated: string;
  leaders: Actor[];
  elites: Actor[];
  factions: Faction[];
  institutions: Institution[];
  externalActors: any[];
  deceasedOrRemoved: any[];
}

export interface Indicator {
  score: number;
  trend: 'stable' | 'increasing' | 'decreasing' | 'volatile';
  description: string;
  factors?: string[];
}

export interface IndicatorData {
  region: string;
  lastUpdated: string;
  political: Record<string, Indicator>;
  economic: Record<string, Indicator>;
  military: Record<string, Indicator>;
  security: Record<string, Indicator>;
  composite: Record<string, Indicator & { calculation?: string; timeframe?: string }>;
}

export interface TimelineEvent {
  date: string;
  event: string;
  category: string;
  impact: 'critical' | 'high' | 'medium' | 'low';
  outcome?: string;
  ongoing?: boolean;
  tags?: string[];
}

export interface TimelineData {
  region: string;
  lastUpdated: string;
  events: TimelineEvent[];
  upcomingEvents: any[];
  periodicEvents: any[];
}

export interface ScenarioDriver {
  name: string;
  currentProbability: number;
  impactIfOccurs: string;
  description: string;
  indicators: string[];
  triggerEvents: string[];
}

export interface ScenarioData {
  region: string;
  lastUpdated: string;
  targetQuestion: string;
  baseCase: {
    probability: number;
    description: string;
    assumptions: string[];
  };
  bullCaseDrivers: {
    description: string;
    drivers: ScenarioDriver[];
    combinedBullProbability: number;
  };
  bearCaseDrivers: {
    description: string;
    drivers: ScenarioDriver[];
    combinedBearProbability: number;
  };
  scenarioMatrix: any[];
  weightedProbability: {
    calculation: string;
    result: number;
    explanation: string;
  };
}

// ============================================================
// DATA LOADING
// ============================================================

const DATA_DIR = path.join(__dirname, '..', 'data');

function loadJsonFile<T>(filePath: string): T | null {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(content) as T;
    }
  } catch (error) {
    logger.warn(`Failed to load ${filePath}:`, error);
  }
  return null;
}

export function loadActors(region: string): ActorData | null {
  const filePath = path.join(DATA_DIR, 'actors', `${region}.json`);
  return loadJsonFile<ActorData>(filePath);
}

export function loadIndicators(region: string): IndicatorData | null {
  const filePath = path.join(DATA_DIR, 'indicators', `${region}.json`);
  return loadJsonFile<IndicatorData>(filePath);
}

export function loadTimeline(region: string): TimelineData | null {
  const filePath = path.join(DATA_DIR, 'timelines', `${region}.json`);
  return loadJsonFile<TimelineData>(filePath);
}

export function loadScenarios(region: string): ScenarioData | null {
  const filePath = path.join(DATA_DIR, 'scenarios', `${region}.json`);
  return loadJsonFile<ScenarioData>(filePath);
}

// ============================================================
// PROMPT FORMATTING
// ============================================================

export function formatActorsForPrompt(actors: ActorData | null): string {
  if (!actors) return 'No structured actor data available.';
  
  const lines: string[] = [];
  
  // Leaders
  if (actors.leaders?.length) {
    lines.push('LEADERS:');
    actors.leaders.forEach(a => {
      lines.push(`  • ${a.name} - ${a.role} (${a.faction || 'N/A'}, ${a.influence} influence)`);
    });
  }
  
  // Key Elites
  if (actors.elites?.length) {
    lines.push('\nKEY ELITES:');
    actors.elites.slice(0, 10).forEach(a => {
      const status = a.status ? `, ${a.status}` : '';
      lines.push(`  • ${a.name} - ${a.role} (${a.faction || 'N/A'}${status})`);
    });
  }
  
  // Factions
  if (actors.factions?.length) {
    lines.push('\nFACTIONS:');
    actors.factions.forEach(f => {
      lines.push(`  • ${f.name} (${f.influence}): ${f.description}`);
      lines.push(`    Key members: ${f.keyMembers.join(', ')}`);
    });
  }
  
  // Institutions
  if (actors.institutions?.length) {
    lines.push('\nINSTITUTIONS:');
    actors.institutions.forEach(i => {
      lines.push(`  • ${i.name} (${i.fullName}) - Head: ${i.head}`);
    });
  }
  
  // External Actors (if relevant)
  if (actors.externalActors?.length) {
    lines.push('\nEXTERNAL ACTORS:');
    actors.externalActors.slice(0, 5).forEach(a => {
      lines.push(`  • ${a.name} (${a.country}): ${a.relevance}`);
    });
  }
  
  lines.push('\n⚠️ ONLY reference actors from this list. Do not invent or include others.');
  
  return lines.join('\n');
}

export function formatIndicatorsForPrompt(indicators: IndicatorData | null): string {
  if (!indicators) return 'No structured indicator data available.';
  
  const lines: string[] = [];
  const trendIcon = (t: string) => t === 'increasing' ? '↑' : t === 'decreasing' ? '↓' : t === 'volatile' ? '~' : '→';
  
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

export function formatTimelineForPrompt(timeline: TimelineData | null): string {
  if (!timeline) return 'No structured timeline data available.';
  
  const lines: string[] = [];
  const impactIcon = (i: string) => i === 'critical' ? '🔴' : i === 'high' ? '🟠' : i === 'medium' ? '🟡' : '⚪';
  
  // Past events (most recent first, limit to 15)
  if (timeline.events?.length) {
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
  if (timeline.upcomingEvents?.length) {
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

export function formatScenariosForPrompt(scenarios: ScenarioData | null): string {
  if (!scenarios) return 'No structured scenario data available.';
  
  const lines: string[] = [];
  
  // Baseline
  lines.push(`BASELINE PROBABILITY: ${Math.round(scenarios.baseCase.probability * 100)}%`);
  lines.push(`Description: ${scenarios.baseCase.description}`);
  
  // Bull case drivers
  if (scenarios.bullCaseDrivers?.drivers?.length) {
    lines.push('\nBULL CASE DRIVERS (would INCREASE probability):');
    scenarios.bullCaseDrivers.drivers.forEach(d => {
      lines.push(`  📈 ${d.name}`);
      lines.push(`     Current P: ${Math.round(d.currentProbability * 100)}% | Impact: ${d.impactIfOccurs}`);
      lines.push(`     Triggers: ${d.triggerEvents.slice(0, 2).join('; ')}`);
    });
    lines.push(`  Combined bull case: ${Math.round(scenarios.bullCaseDrivers.combinedBullProbability * 100)}%`);
  }
  
  // Bear case drivers
  if (scenarios.bearCaseDrivers?.drivers?.length) {
    lines.push('\nBEAR CASE DRIVERS (would DECREASE probability):');
    scenarios.bearCaseDrivers.drivers.slice(0, 4).forEach(d => {
      lines.push(`  📉 ${d.name}`);
      lines.push(`     Current P: ${Math.round(d.currentProbability * 100)}% | Impact: ${d.impactIfOccurs}`);
    });
    lines.push(`  Combined bear case: ${Math.round(scenarios.bearCaseDrivers.combinedBearProbability * 100)}%`);
  }
  
  // Scenario matrix
  if (scenarios.scenarioMatrix?.length) {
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

// ============================================================
// COMBINED LOADER
// ============================================================

export interface StructuredIntelligence {
  actors: ActorData | null;
  indicators: IndicatorData | null;
  timeline: TimelineData | null;
  scenarios: ScenarioData | null;
  formatted: {
    actors: string;
    indicators: string;
    timeline: string;
    scenarios: string;
  };
}

export function loadStructuredIntelligence(region: string): StructuredIntelligence {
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

export default {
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
