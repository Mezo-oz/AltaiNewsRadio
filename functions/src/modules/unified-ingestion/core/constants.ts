// unified-ingestion/core/constants.ts

// ============================================================
// INGESTION THRESHOLDS
// ============================================================

export const COVERAGE_THRESHOLD = 0.8;
export const MIN_WORD_COUNT = 100;
export const MIN_CONTENT_RATIO = 0.7;

export const QUARANTINE_THRESHOLDS = {
  minLetterRatio: 0.55,
  maxBoilerplateCount: 4,
  minUniqueLineRatio: 0.5,
};

export const CIRCUIT_BREAKER_CONFIG = {
  maxConsecutiveFailures: 5,
  pauseDurationMs: 6 * 60 * 60 * 1000,
  maxArticlesPerSourcePerRun: 15,
  maxTotalFetchesPerCategoryRun: 100,
};

// ============================================================
// REGION DETECTION KEYWORDS
// ============================================================

export const REGION_KEYWORDS: Record<string, string[]> = {
  ukraine: [
    'ukraine','ukrainian','kyiv','kiev','zelensky','zelenskyy',
    'donbas','donbass','crimea','kharkiv','odesa','odessa',
    'bakhmut','avdiivka','kherson','zaporizhzhia'
  ],
  russia: [
    'russia','russian','putin','kremlin','moscow','lavrov',
    'shoigu','gerasimov'
  ],
  iran: [
    'iran','iranian','tehran','irgc','khamenei','raisi'
  ],
  israel: [
    'israel','israeli','idf','netanyahu','jerusalem','tel aviv'
  ],
  gaza: [
    'gaza','hamas','rafah','khan younis','jabalia'
  ],
  yemen: [
    'yemen','yemeni','houthi','sanaa','aden','red sea'
  ],
  syria: [
    'syria','syrian','assad','damascus','idlib','aleppo'
  ],
  china: [
    'china','chinese','beijing','pla','xi jinping','taiwan strait'
  ],
  taiwan: [
    'taiwan','taipei','tsai'
  ],
  global: []
};

export function detectRegions(text: string): string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];

  for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
    if (keywords.some(k => lower.includes(k))) {
      hits.push(region);
    }
  }

  return hits.length ? hits : ['global'];
}
