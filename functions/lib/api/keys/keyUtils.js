"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashApiKey = hashApiKey;
exports.generateApiKey = generateApiKey;
const crypto_1 = __importDefault(require("crypto"));
function hashApiKey(rawKey) {
    return crypto_1.default.createHash("sha256").update(rawKey).digest("hex");
}
/**
 * Generate a new API key with hash
 * Format: anr_live_<uuid> or anr_test_<uuid>
 */
function generateApiKey(prefix = "anr_live") {
    const rawKey = `${prefix}_${crypto_1.default.randomUUID()}`;
    return { rawKey, keyHash: hashApiKey(rawKey) };
}
//# sourceMappingURL=keyUtils.js.map