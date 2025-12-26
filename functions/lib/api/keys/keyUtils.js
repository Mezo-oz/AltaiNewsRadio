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
function generateApiKey(prefix = "aie_live") {
    const rawKey = `${prefix}_${crypto_1.default.randomBytes(24).toString("hex")}`;
    return { rawKey, keyHash: hashApiKey(rawKey) };
}
//# sourceMappingURL=keyUtils.js.map