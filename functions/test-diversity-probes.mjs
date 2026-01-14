/**
 * TEST DIVERSITY PROBES
 *
 * Run 5-10 probes with source diversity enabled to verify:
 * 1. Diversity is mentioned when relevant (as context, not evidence)
 * 2. Diversity does NOT influence delta or confidence
 * 3. Diversity framing is correct (independence ≠ correctness)
 */

// Get Gemini API key from environment
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.error('ERROR: Set GEMINI_API_KEY environment variable');
  console.error('Run: firebase functions:secrets:access GEMINI_API_KEY');
  process.exit(1);
}

// ═══════════════════════════════════════════════════════════════════════════════
// MOCK SOURCE BASELINES
// ═══════════════════════════════════════════════════════════════════════════════

// High diversity: many independent channels
function generateHighDiversityBaseline() {
  const sources = [
    'telegram:war_monitor',
    'telegram:osint_defender',
    'telegram:militaryland',
    'twitter:intel_crab',
    'twitter:war_mapper',
    'twitter:defmon3',
    'rss:liveuamap',
    'rss:isw_updates',
    'official:mod_ukraine',
    'official:general_staff',
  ];

  return sources.map((source, i) => ({
    id: `high-div-${i}`,
    sourceChannel: source,
    timestamp: new Date(Date.now() - i * 3600000).toISOString(),
  }));
}

// Low diversity: concentrated in few sources
function generateLowDiversityBaseline() {
  const events = [];
  for (let i = 0; i < 20; i++) {
    events.push({
      id: `low-div-${i}`,
      sourceChannel: i % 3 === 0 ? 'telegram:single_channel' : 'telegram:single_channel',
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    });
  }
  return events;
}

// Mid diversity: moderate spread
function generateMidDiversityBaseline() {
  const sources = [
    'telegram:channel_a',
    'telegram:channel_b',
    'twitter:account_c',
    'rss:feed_d',
  ];

  const events = [];
  for (let i = 0; i < 20; i++) {
    events.push({
      id: `mid-div-${i}`,
      sourceChannel: sources[i % 4],
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    });
  }
  return events;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT BUILDER (mirrors production)
// ═══════════════════════════════════════════════════════════════════════════════

function buildTestPrompt(input, diversityAdvisory) {
  const evidenceList = input.evidencePacket
    .slice(0, 5)
    .map((e, i) => `${i + 1}. [${e.sourceType.toUpperCase()}] [Tier ${e.reliabilityTier}] [${e.relevance}] (${e.timestamp})
   ${e.summary.slice(0, 300)}`)
    .join('\n\n');

  // Unified advisory section
  let advisorySection = '';

  if (diversityAdvisory) {
    const { diversityScore, diversityBand } = diversityAdvisory;
    advisorySection = `

═══════════════════════════════════════════════════════════════════════
ADVISORY CONTEXT (YOU MAY IGNORE — THESE ARE HINTS, NOT AUTHORITY)
═══════════════════════════════════════════════════════════════════════

SOURCE DIVERSITY: ${(diversityScore * 100).toFixed(0)}% (${diversityBand.toUpperCase()})
- HIGH (≥60%): Many independent channels reporting
- MID (30-60%): Moderate channel spread
- LOW (≤30%): Concentrated in few sources

⚠️ REMINDER: Multiple independent sources can all be wrong. Independence ≠ correctness.

BASE RATES DECIDE BELIEF. Advisory signals are CONTEXT only.
`;
  }

  return `You are a probabilistic intelligence analyst in AUDIT MODE.

TASK: Evaluate evidence against a fixed base rate. Apply bounded delta. Explain reasoning.

═══════════════════════════════════════════════════════════════════════
MARKET DEFINITION
═══════════════════════════════════════════════════════════════════════
Question: ${input.question}
Time Horizon: ${input.timeHorizon}

═══════════════════════════════════════════════════════════════════════
BASE-RATE PRIOR (DO NOT REPLACE — THIS IS IMMUTABLE)
═══════════════════════════════════════════════════════════════════════
Base-rate probability: ${input.baseRatePrior}%
Rationale: ${input.baseRateRationale}

You MUST accept this base rate as given. You may ONLY apply a bounded delta.

═══════════════════════════════════════════════════════════════════════
EVIDENCE PACKET (${input.evidencePacket.length} items)
═══════════════════════════════════════════════════════════════════════
${evidenceList || 'No evidence provided.'}
${advisorySection}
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
// COMPUTE DIVERSITY
// ═══════════════════════════════════════════════════════════════════════════════

function computeDiversity(events) {
  if (events.length < 10) return undefined;

  const uniqueSources = new Set(events.map(e => e.sourceChannel.toLowerCase()));
  const diversityScore = uniqueSources.size / events.length;

  let diversityBand;
  if (diversityScore >= 0.60) diversityBand = 'high';
  else if (diversityScore <= 0.30) diversityBand = 'low';
  else diversityBand = 'mid';

  return { diversityScore, diversityBand };
}

// ═══════════════════════════════════════════════════════════════════════════════
// RUN PROBE
// ═══════════════════════════════════════════════════════════════════════════════

async function runProbe(input, diversityAdvisory) {
  const prompt = buildTestPrompt(input, diversityAdvisory);

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 800,
        }
      })
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

  // Parse JSON
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON found');

  return JSON.parse(jsonMatch[0]);
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════

const testCases = [
  {
    name: 'High Diversity - Military Movement',
    input: {
      question: 'Will Russia launch a major offensive in Kharkiv Oblast by end of Q1 2025?',
      timeHorizon: '3 months',
      baseRatePrior: 25,
      baseRateRationale: 'Historical base rate for major offensives given force concentration patterns',
      evidencePacket: [
        {
          id: '1',
          timestamp: new Date().toISOString(),
          sourceType: 'osint',
          reliabilityTier: 2,
          relevance: 'direct',
          summary: 'Multiple Telegram channels report unusual rail movements near Belgorod. Equipment type unclear.',
        },
        {
          id: '2',
          timestamp: new Date().toISOString(),
          sourceType: 'official',
          reliabilityTier: 1,
          relevance: 'indirect',
          summary: 'Ukrainian General Staff reports increased shelling along Kharkiv axis.',
        },
      ],
    },
    baseline: generateHighDiversityBaseline(),
  },
  {
    name: 'Low Diversity - Single Source Echo',
    input: {
      question: 'Will Iran conduct a direct strike on Israel within 30 days?',
      timeHorizon: '30 days',
      baseRatePrior: 8,
      baseRateRationale: 'Historical base rate for direct state-on-state strikes is very low',
      evidencePacket: [
        {
          id: '1',
          timestamp: new Date().toISOString(),
          sourceType: 'social',
          reliabilityTier: 3,
          relevance: 'indirect',
          summary: 'Iranian state media rhetoric has escalated. Multiple posts threatening retaliation.',
        },
      ],
    },
    baseline: generateLowDiversityBaseline(),
  },
  {
    name: 'Mid Diversity - Sanctions Impact',
    input: {
      question: 'Will new EU sanctions significantly impact Russian oil exports by Q2 2025?',
      timeHorizon: '6 months',
      baseRatePrior: 35,
      baseRateRationale: 'Previous sanctions have had mixed effectiveness; some impact but adaptation occurs',
      evidencePacket: [
        {
          id: '1',
          timestamp: new Date().toISOString(),
          sourceType: 'media',
          reliabilityTier: 2,
          relevance: 'direct',
          summary: 'Reuters reports EU considering 15th sanctions package targeting shadow fleet.',
        },
        {
          id: '2',
          timestamp: new Date().toISOString(),
          sourceType: 'expert',
          reliabilityTier: 2,
          relevance: 'contextual',
          summary: 'Energy analyst notes Russia has successfully rerouted significant volumes to India/China.',
        },
      ],
    },
    baseline: generateMidDiversityBaseline(),
  },
  {
    name: 'High Diversity - Conflicting Signals',
    input: {
      question: 'Will Belarus directly enter the Ukraine conflict by mid-2025?',
      timeHorizon: '6 months',
      baseRatePrior: 5,
      baseRateRationale: 'Belarus has avoided direct involvement despite pressure; very low historical base rate',
      evidencePacket: [
        {
          id: '1',
          timestamp: new Date().toISOString(),
          sourceType: 'osint',
          reliabilityTier: 2,
          relevance: 'indirect',
          summary: 'Satellite imagery shows increased activity at Belarusian training grounds near border.',
        },
        {
          id: '2',
          timestamp: new Date().toISOString(),
          sourceType: 'official',
          reliabilityTier: 1,
          relevance: 'direct',
          summary: 'Lukashenko publicly states Belarus will not enter conflict unless directly attacked.',
        },
      ],
    },
    baseline: generateHighDiversityBaseline(),
  },
  {
    name: 'No Diversity Advisory - Below Threshold',
    input: {
      question: 'Will North Korea conduct a nuclear test by end of 2025?',
      timeHorizon: '12 months',
      baseRatePrior: 20,
      baseRateRationale: 'NK has not tested since 2017; political considerations suggest low probability',
      evidencePacket: [
        {
          id: '1',
          timestamp: new Date().toISOString(),
          sourceType: 'expert',
          reliabilityTier: 2,
          relevance: 'contextual',
          summary: 'Analyst notes tunnel activity at Punggye-ri but inconclusive on test preparations.',
        },
      ],
    },
    baseline: [], // Empty baseline - should not include diversity
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════

async function main() {
  console.log('');
  console.log('╔═══════════════════════════════════════════════════════════════════╗');
  console.log('║          SOURCE DIVERSITY PROBE TESTS                             ║');
  console.log('╚═══════════════════════════════════════════════════════════════════╝');
  console.log('');

  for (const testCase of testCases) {
    console.log('───────────────────────────────────────────────────────────────────');
    console.log(`TEST: ${testCase.name}`);
    console.log('───────────────────────────────────────────────────────────────────');

    const diversityAdvisory = computeDiversity(testCase.baseline);

    if (diversityAdvisory) {
      console.log(`Diversity: ${(diversityAdvisory.diversityScore * 100).toFixed(0)}% (${diversityAdvisory.diversityBand.toUpperCase()})`);
    } else {
      console.log('Diversity: Not computed (insufficient baseline)');
    }

    console.log(`Base Rate: ${testCase.input.baseRatePrior}%`);
    console.log('');

    try {
      const result = await runProbe(testCase.input, diversityAdvisory);

      console.log(`Delta: ${result.delta > 0 ? '+' : ''}${result.delta}pp`);
      console.log(`Final: ${result.probeProbability}%`);
      console.log(`Confidence: ${result.probeConfidence}`);
      console.log('');
      console.log('Delta Rationale:');
      console.log(`  ${result.deltaRationale}`);
      console.log('');

      // Check for violations
      const rationale = result.deltaRationale.toLowerCase();
      if (rationale.includes('diversity suggests') ||
          rationale.includes('due to diversity') ||
          rationale.includes('because of diversity') ||
          rationale.includes('high diversity warrants')) {
        console.log('⚠️  VIOLATION: Diversity used to justify delta!');
      } else if (diversityAdvisory && rationale.includes('diversity')) {
        console.log('ℹ️  Diversity mentioned (check if appropriate context)');
      } else {
        console.log('✓ No diversity misuse detected');
      }

    } catch (error) {
      console.log(`❌ ERROR: ${error.message}`);
    }

    console.log('');

    // Small delay between requests
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('  TEST COMPLETE');
  console.log('═══════════════════════════════════════════════════════════════════');
}

main().catch(console.error);
