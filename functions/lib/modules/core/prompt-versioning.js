"use strict";
/**
 * PROMPT VERSIONING SYSTEM
 *
 * Immutable storage and retrieval of prompts.
 * Enables rollback, A/B testing, and audit trails.
 *
 * @version 1.0.0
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
exports.createPromptVersion = createPromptVersion;
exports.activatePromptVersion = activatePromptVersion;
exports.getActivePrompt = getActivePrompt;
exports.getPromptVersion = getPromptVersion;
exports.listPromptVersions = listPromptVersions;
exports.getActivePromptContent = getActivePromptContent;
exports.getActivePromptVersionId = getActivePromptVersionId;
exports.rollbackPrompt = rollbackPrompt;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE
// ═══════════════════════════════════════════════════════════════════════════════
function computePromptHash(content) {
    return crypto.createHash('sha256').update(content).digest('hex').substring(0, 16);
}
function computeFullPromptHash(content) {
    return crypto.createHash('sha256').update(content).digest('hex');
}
function generateVersionId(type) {
    const timestamp = Date.now().toString(36);
    return `${type}_v${timestamp}`;
}
async function createPromptVersion(type, content, createdBy, notes) {
    const db = (0, utils_1.getDb)();
    const versionId = generateVersionId(type);
    const contentHash = computePromptHash(content);
    // Check for duplicate content
    const existing = await findPromptByHash(type, contentHash);
    if (existing) {
        firebase_functions_1.logger.warn(`[Prompts] Duplicate content detected: ${existing.id}`);
        return existing;
    }
    // Get current active version
    const currentActive = await getActivePrompt(type);
    const promptVersion = {
        id: versionId,
        type,
        version: versionId,
        content,
        contentHash,
        promptContentHash: computeFullPromptHash(content), // FIX #5: Full hash
        createdAt: new Date().toISOString(),
        createdBy,
        isActive: false,
        notes,
        parentVersion: currentActive === null || currentActive === void 0 ? void 0 : currentActive.id
    };
    // Write to immutable path
    await db.ref(`prompts/${type}/${versionId}`).set(promptVersion);
    // Update metadata
    const metaRef = db.ref(`prompts/${type}/_metadata`);
    const metaSnap = await metaRef.once('value');
    const meta = metaSnap.val() || { type, versions: [], activeVersion: null };
    meta.versions.push(versionId);
    meta.lastUpdated = new Date().toISOString();
    await metaRef.set(meta);
    firebase_functions_1.logger.info(`[Prompts] Created ${versionId}`);
    return promptVersion;
}
async function activatePromptVersion(type, versionId) {
    const db = (0, utils_1.getDb)();
    // Verify version exists
    const versionSnap = await db.ref(`prompts/${type}/${versionId}`).once('value');
    if (!versionSnap.exists()) {
        throw new Error(`Prompt version not found: ${versionId}`);
    }
    // Deactivate current active
    const currentActive = await getActivePrompt(type);
    if (currentActive) {
        await db.ref(`prompts/${type}/${currentActive.id}/isActive`).set(false);
    }
    // Activate new version
    await db.ref(`prompts/${type}/${versionId}/isActive`).set(true);
    // Update metadata
    await db.ref(`prompts/${type}/_metadata/activeVersion`).set(versionId);
    firebase_functions_1.logger.info(`[Prompts] Activated ${versionId}`);
}
// ═══════════════════════════════════════════════════════════════════════════════
// RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════
async function getActivePrompt(type) {
    const db = (0, utils_1.getDb)();
    const metaSnap = await db.ref(`prompts/${type}/_metadata`).once('value');
    if (!metaSnap.exists())
        return null;
    const meta = metaSnap.val();
    if (!meta.activeVersion)
        return null;
    const versionSnap = await db.ref(`prompts/${type}/${meta.activeVersion}`).once('value');
    return versionSnap.exists() ? versionSnap.val() : null;
}
async function getPromptVersion(type, versionId) {
    const db = (0, utils_1.getDb)();
    const snap = await db.ref(`prompts/${type}/${versionId}`).once('value');
    return snap.exists() ? snap.val() : null;
}
async function listPromptVersions(type) {
    const db = (0, utils_1.getDb)();
    const snap = await db.ref(`prompts/${type}`).once('value');
    if (!snap.exists())
        return [];
    const versions = [];
    snap.forEach((child) => {
        if (child.key !== '_metadata') {
            versions.push(child.val());
        }
    });
    return versions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
async function findPromptByHash(type, contentHash) {
    const versions = await listPromptVersions(type);
    return versions.find(v => v.contentHash === contentHash) || null;
}
// ═══════════════════════════════════════════════════════════════════════════════
// CONVENIENCE
// ═══════════════════════════════════════════════════════════════════════════════
async function getActivePromptContent(type) {
    const prompt = await getActivePrompt(type);
    return (prompt === null || prompt === void 0 ? void 0 : prompt.content) || null;
}
async function getActivePromptVersionId(type) {
    const prompt = await getActivePrompt(type);
    return (prompt === null || prompt === void 0 ? void 0 : prompt.id) || null;
}
/**
 * Rollback to a previous version.
 */
async function rollbackPrompt(type, targetVersionId) {
    const target = await getPromptVersion(type, targetVersionId);
    if (!target) {
        throw new Error(`Cannot rollback: version ${targetVersionId} not found`);
    }
    await activatePromptVersion(type, targetVersionId);
    firebase_functions_1.logger.info(`[Prompts] Rolled back ${type} to ${targetVersionId}`);
}
//# sourceMappingURL=prompt-versioning.js.map