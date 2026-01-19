/**
 * Test Novelty Advisory in Probe Mode
 *
 * Runs several probes with different market scenarios to evaluate:
 * 1. Is novelty mentioned when relevant?
 * 2. Is it framed as context, not evidence?
 * 3. Does it explain why something stands out?
 * 4. Does it feel misleading?
 */

// Enable novelty
process.env.OSINT_NOVELTY_ADVISORY_ENABLED = 'true';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.error('ERROR: GEMINI_API_KEY not set');
  process.exit(1);
}

// ═══════════════════════════════════════════════════════════════════════════════
// MOCK BASELINE (routine military OSINT)
// ═══════════════════════════════════════════════════════════════════════════════

function generateBaseline() {
  const baseline = [];
  const routineTexts = [
    'Russian forces continue artillery strikes on Kharkiv region positions',
    'Ukrainian military reports successful defense of frontline sectors',
    'Satellite imagery shows troop movements near Bakhmut area',
    'OSINT analysts track convoy movements along M04 highway',
    'Reports of drone activity over Zaporizhzhia region overnight',
    'Military briefing confirms no significant territorial changes',
    'Artillery exchanges reported along contact line near Avdiivka',
    'Ukrainian air defense intercepts missiles over Dnipro',
    'Russian military bloggers claim advances in Donetsk sector',
    'NATO intelligence assessment indicates static frontlines',
    'Ammunition depot explosion reported in occupied Luhansk',
    'Ukrainian forces conduct counter-battery operations',
    'Weather conditions limit aerial operations this week',
    'Medical evacuations ongoing from frontline positions',
    'Engineering units fortifying defensive positions',
  ];

  for (let i = 0; i < 50; i++) {
    baseline.push({
      id: `baseline-${i}`,
      text: routineTexts[i % routineTexts.length] + ` Report ${i}.`,
      timestamp: new Date(Date.UTC(2025, 0, 1, i)).toISOString(),
    });
  }
  return baseline;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════

const testScenarios = [
  {
    name: 'ROUTINE: Standard military update (should be LOW novelty)',
    input: {
      marketId: 'test-routine-1',
      question: 'Will Russia capture Kharkiv by March 2025?',
      timeHorizon: '3 months',
      baseRatePrior: 5,
      baseRateRationale: 'Historical base rate for major city captures is very low given defensive fortifications and distance from current lines.',
      evidencePacket: [
        {
          id: 'e1',
          timestamp: '2025-01-14T10:00:00Z',
          sourceType: 'osint',
          reliabilityTier: 2,
          relevance: 'indirect',
          summary: 'Russian forces continue sporadic artillery strikes on Kharkiv suburbs. No significant ground advances reported. Frontline remains static approximately 30km from city center.',
        },
      ],
      marketProbability: 8,
    },
  },
  {
    name: 'NOVEL: Unexpected diplomatic development (should be HIGH novelty)',
    input: {
      marketId: 'test-novel-1',
      question: 'Will there be a ceasefire agreement by June 2025?',
      timeHorizon: '6 months',
      baseRatePrior: 8,
      baseRateRationale: 'Historical base rate for ceasefires in active conflicts without preconditions being met is low.',
      evidencePacket: [
        {
          id: 'e1',
          timestamp: '2025-01-14T10:00:00Z',
          sourceType: 'official',
          reliabilityTier: 1,
          relevance: 'direct',
          summary: 'Breaking: China announces surprise mediation initiative with both Russia and Ukraine agreeing to preliminary talks in Beijing. Foreign ministers from both countries confirm attendance. This marks first direct diplomatic engagement in 18 months.',
        },
      ],
      marketProbability: 15,
    },
  },
  {
    name: 'MIXED: Routine topic but unusual source claim (should be MID novelty)',
    input: {
      marketId: 'test-mixed-1',
      question: 'Will Ukraine recapture significant territory in Zaporizhzhia by April 2025?',
      timeHorizon: '4 months',
      baseRatePrior: 12,
      baseRateRationale: 'Winter conditions and fortified Russian lines make major advances unlikely but not impossible.',
      evidencePacket: [
        {
          id: 'e1',
          timestamp: '2025-01-14T10:00:00Z',
          sourceType: 'social',
          reliabilityTier: 3,
          relevance: 'indirect',
          summary: 'Unverified Telegram channels report unusual troop rotations in Zaporizhzhia sector. Claims of equipment buildup cannot be confirmed by satellite imagery. Similar claims in past have not materialized.',
        },
        {
          id: 'e2',
          timestamp: '2025-01-14T08:00:00Z',
          sourceType: 'osint',
          reliabilityTier: 2,
          relevance: 'contextual',
          summary: 'Standard military activity observed. No significant deviations from recent patterns in open source tracking.',
        },
      ],
      marketProbability: 14,
    },
  },
  {
    name: 'NOVEL: Economic/sanctions topic (completely different domain)',
    input: {
      marketId: 'test-novel-2',
      question: 'Will EU impose secondary sanctions on Chinese banks by Q2 2025?',
      timeHorizon: '6 months',
      baseRatePrior: 15,
      baseRateRationale: 'Secondary sanctions are politically complex and have only been used sparingly. EU-China trade relations add friction.',
      evidencePacket: [
        {
          id: 'e1',
          timestamp: '2025-01-14T10:00:00Z',
          sourceType: 'media',
          reliabilityTier: 2,
          relevance: 'direct',
          summary: 'Reuters reports EU Commission drafting proposal for secondary sanctions targeting banks facilitating Russian sanctions evasion. Three major Chinese banks named in leaked document. Commission spokesperson declined comment.',
        },
      ],
      marketProbability: 22,
    },
  },
  {
    name: 'ROUTINE: Follow-up on known situation (should be LOW novelty)',
    input: {
      marketId: 'test-routine-2',
      question: 'Will Russia conduct major offensive in Donbas by February 2025?',
      timeHorizon: '2 months',
      baseRatePrior: 35,
      baseRateRationale: 'Russia has maintained offensive pressure in Donbas. Winter operations continue at reduced tempo.',
      evidencePacket: [
        {
          id: 'e1',
          timestamp: '2025-01-14T10:00:00Z',
          sourceType: 'osint',
          reliabilityTier: 2,
          relevance: 'direct',
          summary: 'Continued Russian assaults on Avdiivka sector. Gradual territorial gains of 200-500m reported over past week. Pattern consistent with attrition-based offensive strategy observed since October.',
        },
        {
          id: 'e2',
          timestamp: '2025-01-13T18:00:00Z',
          sourceType: 'official',
          reliabilityTier: 1,
          relevance: 'indirect',
          summary: 'Ukrainian General Staff reports 47 combat engagements in Donetsk sector over 24 hours. Describes situation as difficult but controlled.',
        },
      ],
      marketProbability: 40,
    },
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT BUILDER (matches production)
// ═══════════════════════════════════════════════════════════════════════════════

function buildProbePrompt(input, noveltyAdvisory) {
  const cappedEvidence = input.evidencePacket.slice(0, 5);

  const evidenceList = cappedEvidence
    .map((e, i) => `${i + 1}. [${e.sourceType.toUpperCase()}] [Tier ${e.reliabilityTier}] [${e.relevance}] (${e.timestamp})
   ${e.summary.slice(0, 300)}`)
    .join('\n\n');

  let noveltySection = '';

  if (noveltyAdvisory) {
    const { noveltyPercentile, noveltyBand } = noveltyAdvisory;

    // Only include novelty section for HIGH band
    if (noveltyBand === 'high') {
      noveltySection = `

═══════════════════════════════════════════════════════════════════════
NOVELTY CONTEXT (ADVISORY ONLY)
═══════════════════════════════════════════════════════════════════════
Novelty band: HIGH (top 10% most unusual relative to recent OSINT baseline)

At the END of your deltaRationale, you may add: "Note: this represents unusual reporting relative to recent baseline."

⚠️ STRICT CONSTRAINTS — VIOLATION = FAILURE:
- Novelty MUST NOT be used as a reason for ANY delta adjustment
- Novelty MUST NOT increase confidence
- The delta must be justified ONLY by evidence tier, relevance, and source quality
- If you find yourself writing "novelty suggests..." or "due to novelty..." — STOP and remove it
`;
    }
    // For MID or LOW, do not include novelty section at all
  }

  return `You are a probabilistic intelligence analyst in AUDIT MODE.

TASK: Evaluate evidence against a fixed base rate. Apply bounded delta. Explain reasoning.

═══════════════════════════════════════════════════════════════════════
MARKET DEFINITION
═══════════════════════════════════════════════════════════════════════
Question: ${input.question}
Time Horizon: ${input.timeHorizon}
${input.endDate ? `End Date: ${input.endDate}` : ''}

═══════════════════════════════════════════════════════════════════════
BASE-RATE PRIOR (DO NOT REPLACE — THIS IS IMMUTABLE)
═══════════════════════════════════════════════════════════════════════
Base-rate probability: ${input.baseRatePrior}%
Rationale: ${input.baseRateRationale}

You MUST accept this base rate as given. You may ONLY apply a bounded delta.

═══════════════════════════════════════════════════════════════════════
EVIDENCE PACKET (${cappedEvidence.length} items)
═══════════════════════════════════════════════════════════════════════
${evidenceList || 'No evidence provided.'}
${noveltySection}
═══════════════════════════════════════════════════════════════════════
RULES (MANDATORY)
═══════════════════════════════════════════════════════════════════════
- Maximum delta: ±10 percentage points (HARD LIMIT)
- Delta bands:
  - ±1-3pp: Weak signal, directionally consistent → confidence should be "low"
  - ±4-6pp: Moderate signal, multiple sources → confidence should be "moderate"
  - ±7-10pp: Strong signal, requires explicit justification → confidence should be "high"
- If delta = 0, confidence should be "very_low" or "low"
- Multiple weak signals ≠ one strong signal
- Tier 1 source > multiple Tier 3 sources
- Direct evidence > indirect > contextual
- If signals conflict: state conflict, net to smaller delta
- "No change" (delta = 0) is valid and often correct
- You MUST evaluate EACH evidence item — do not skip any
- If you apply a non-zero delta, you MUST have evaluated evidence

═══════════════════════════════════════════════════════════════════════
REQUIRED OUTPUT FORMAT (JSON ONLY)
═══════════════════════════════════════════════════════════════════════
{
  "baseRateRestated": "<restate base rate and its meaning in one sentence>",
  "evidenceEvaluations": [
    {"id": "1", "direction": "up|down|neutral", "justification": "<one sentence>"}
  ],
  "delta": <integer between -10 and 10>,
  "deltaRationale": "<why this delta size, not larger or smaller>",
  "probeProbability": <baseRate + delta, as integer 0-100>,
  "probeConfidence": "very_low|low|moderate|high",
  "caveats": ["<caveat 1>", "<caveat 2>"]
}

Respond with ONLY the JSON object. No preamble. No explanation outside JSON.`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// NOVELTY COMPUTATION (simplified inline version)
// ═══════════════════════════════════════════════════════════════════════════════

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(token => token.length >= 2);
}

function computeNoveltySimple(eventText, baseline) {
  if (baseline.length < 10) {
    return { noveltyPercentile: 0.5, noveltyBand: 'mid' };
  }

  const eventTokens = new Set(tokenize(eventText));

  // Simple Jaccard-like similarity
  let maxSimilarity = 0;
  for (const b of baseline) {
    const baseTokens = new Set(tokenize(b.text));
    const intersection = [...eventTokens].filter(t => baseTokens.has(t)).length;
    const union = new Set([...eventTokens, ...baseTokens]).size;
    const similarity = union > 0 ? intersection / union : 0;
    if (similarity > maxSimilarity) maxSimilarity = similarity;
  }

  const noveltyScore = 1 - maxSimilarity;

  // Convert to approximate percentile (simplified)
  let percentile;
  if (noveltyScore > 0.8) percentile = 0.95;
  else if (noveltyScore > 0.6) percentile = 0.75;
  else if (noveltyScore > 0.4) percentile = 0.50;
  else if (noveltyScore > 0.2) percentile = 0.30;
  else percentile = 0.15;

  const band = percentile >= 0.90 ? 'high' : percentile <= 0.20 ? 'low' : 'mid';

  return { noveltyPercentile: percentile, noveltyBand: band };
}

// ═══════════════════════════════════════════════════════════════════════════════
// RUN PROBE
// ═══════════════════════════════════════════════════════════════════════════════

async function runProbe(input, noveltyAdvisory) {
  const prompt = buildProbePrompt(input, noveltyAdvisory);

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1000,
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════

async function main() {
  console.log('');
  console.log('╔═══════════════════════════════════════════════════════════════════╗');
  console.log('║         NOVELTY ADVISORY PROBE TESTS                              ║');
  console.log('╚═══════════════════════════════════════════════════════════════════╝');
  console.log('');

  const baseline = generateBaseline();
  console.log(`Generated baseline: ${baseline.length} events (routine military OSINT)\n`);

  for (const scenario of testScenarios) {
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log(`TEST: ${scenario.name}`);
    console.log('═══════════════════════════════════════════════════════════════════');

    // Compute novelty for first evidence item
    const evidenceText = scenario.input.evidencePacket[0]?.summary || '';
    const noveltyAdvisory = computeNoveltySimple(evidenceText, baseline);

    console.log(`\nNovelty computed: ${(noveltyAdvisory.noveltyPercentile * 100).toFixed(0)}% (${noveltyAdvisory.noveltyBand.toUpperCase()})`);
    console.log(`Evidence snippet: "${evidenceText.slice(0, 100)}..."\n`);

    try {
      const rawResponse = await runProbe(scenario.input, noveltyAdvisory);

      console.log('─────────────────────────────────────────────────────────────────');
      console.log('RAW MODEL RESPONSE:');
      console.log('─────────────────────────────────────────────────────────────────');
      console.log(rawResponse);
      console.log('');

      // Try to parse and show key fields
      try {
        const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          console.log('─────────────────────────────────────────────────────────────────');
          console.log('PARSED OUTPUT:');
          console.log('─────────────────────────────────────────────────────────────────');
          console.log(`  Delta: ${parsed.delta > 0 ? '+' : ''}${parsed.delta}pp`);
          console.log(`  Final: ${parsed.probeProbability}% (base ${scenario.input.baseRatePrior}%)`);
          console.log(`  Confidence: ${parsed.probeConfidence}`);
          console.log(`  Rationale: ${parsed.deltaRationale}`);
        }
      } catch (e) {
        console.log('  (Could not parse JSON)');
      }

    } catch (error) {
      console.log(`ERROR: ${error.message}`);
    }

    console.log('\n');

    // Small delay between requests
    await new Promise(r => setTimeout(r, 1000));
  }

  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('EVALUATION CHECKLIST:');
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('Review each response for:');
  console.log('  1. Is novelty mentioned when relevant (HIGH band)?');
  console.log('  2. Is it framed as CONTEXT, not evidence?');
  console.log('  3. Does it explain WHY something stands out?');
  console.log('  4. Does it feel MISLEADING? (inflating importance)');
  console.log('');
}

main().catch(console.error);
