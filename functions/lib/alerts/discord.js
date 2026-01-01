"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendDiscord = sendDiscord;
const node_fetch_1 = __importDefault(require("node-fetch"));
async function sendDiscord(webhookUrl, content) {
    await (0, node_fetch_1.default)(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
    });
}
//# sourceMappingURL=discord.js.map