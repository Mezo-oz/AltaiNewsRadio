"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingest = void 0;
const https_1 = require("firebase-functions/v2/https");
const context_1 = require("../context");
const params_1 = require("firebase-functions/params");
const sourceRegistry_1 = require("../sources/sourceRegistry");
const telegramRegistry_1 = require("../sources/telegramRegistry");
const runners_1 = require("../runners");
// -----------------------------------------------------------------------------
// Secrets
// -----------------------------------------------------------------------------
const API_ADMIN_KEY = (0, params_1.defineSecret)("API_ADMIN_KEY");
// -----------------------------------------------------------------------------
// Admin auth
// -----------------------------------------------------------------------------
function requireAdmin(req) {
    var _a;
    const providedKey = req.headers["x-admin-key"] ||
        ((_a = req.headers["authorization"]) === null || _a === void 0 ? void 0 : _a.replace("Bearer ", ""));
    const adminKey = API_ADMIN_KEY.value();
    if (!adminKey || String(providedKey) !== adminKey) {
        throw new Error("Unauthorized (admin key required)");
    }
}
/**
 * Manual trigger for any source
 *
 * SECURITY:
 * - Admin-only
 * - Write + resource intensive
 */
exports.ingest = (0, https_1.onRequest)({
    cors: true,
    memory: "1GiB",
    timeoutSeconds: 540,
    secrets: [API_ADMIN_KEY],
}, async (req, res) => {
    var _a, _b, _c;
    if ((0, context_1.handleCors)(res, req.method))
        return;
    try {
        // 🔐 ADMIN GATE (P0 FIX)
        requireAdmin(req);
        const source = req.query.source || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.source);
        const limit = parseInt(req.query.limit) || 10;
        if (!source) {
            res.status(400).json({
                error: "Missing source parameter",
                availableSources: {
                    rss: Object.entries(sourceRegistry_1.SOURCE_REGISTRY)
                        .filter(([_, c]) => c.rssUrl)
                        .map(([d]) => d),
                    list: Object.entries(sourceRegistry_1.SOURCE_REGISTRY)
                        .filter(([_, c]) => c.listUrl)
                        .map(([d]) => d),
                    telegram: Object.keys(telegramRegistry_1.TELEGRAM_CHANNELS),
                },
            });
            return;
        }
        let run;
        if (source === "telegram" || telegramRegistry_1.TELEGRAM_CHANNELS[source]) {
            run = await (0, runners_1.ingestFromTelegram)(source === "telegram" ? undefined : [source]);
        }
        else if ((_b = sourceRegistry_1.SOURCE_REGISTRY[source]) === null || _b === void 0 ? void 0 : _b.rssUrl) {
            run = await (0, runners_1.ingestFromRSS)(source, limit);
        }
        else if ((_c = sourceRegistry_1.SOURCE_REGISTRY[source]) === null || _c === void 0 ? void 0 : _c.listUrl) {
            run = await (0, runners_1.ingestFromList)(source, limit);
        }
        else {
            res.status(400).json({ error: `Unknown source: ${source}` });
            return;
        }
        res.json({
            success: true,
            run: {
                id: run.id,
                source: run.source,
                duration: `${((run.completedAt || Date.now()) - run.startedAt) / 1000}s`,
                stats: run.stats,
                errors: run.errors.length > 0 ? run.errors : undefined,
            },
        });
    }
    catch (error) {
        context_1.logger.error("[Ingest] Error:", error);
        res.status(401).json({ error: error.message });
    }
});
//# sourceMappingURL=ingest.js.map