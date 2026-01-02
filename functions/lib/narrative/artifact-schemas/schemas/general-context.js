"use strict";
/**
 * ARTIFACT SCHEMAS - GENERAL CONTEXT (FALLBACK ONLY)
 *
 * Schema for general context artifact:
 * - Only used when all authoritative providers fail
 * - Must be clearly labeled as contextual background, NOT factual claims
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.GeneralContextArtifact = exports.GeneralContextValue = void 0;
const zod_1 = require("zod");
const envelope_1 = require("../envelope");
// ═══════════════════════════════════════════════════════════════════════════════
// GENERAL CONTEXT
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * General context artifact - only used when all authoritative providers fail
 * Must be clearly labeled as contextual background, NOT factual claims
 */
exports.GeneralContextValue = zod_1.z.object({
    contentType: zod_1.z.literal('contextual_background'),
    background: zod_1.z.string().describe('General background information'),
    topics: zod_1.z.array(zod_1.z.string()).describe('Topics covered'),
    limitations: zod_1.z.string().describe('What this context does NOT cover'),
    disclaimer: zod_1.z.string().describe('Warning about non-authoritative source')
});
exports.GeneralContextArtifact = envelope_1.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('general_context'),
    value: exports.GeneralContextValue
});
//# sourceMappingURL=general-context.js.map