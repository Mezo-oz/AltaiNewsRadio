"use strict";
/**
 * Admin Resolution Command Watcher (V1.1)
 *
 * Listens to RTDB admin command queue and executes manual resolutions.
 * NO HTTP. NO AUTH. RTDB RULES enforce access.
 *
 * Path watched:
 *   /admin_commands/resolve/{commandId}
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminResolveWatcher = void 0;
const database_1 = require("firebase-functions/v2/database");
const firebase_functions_1 = require("firebase-functions");
const ingestResolution_1 = require("./ingestResolution");
exports.adminResolveWatcher = (0, database_1.onValueWritten)({
    ref: "/admin_commands/resolve/{commandId}",
    region: "us-central1",
}, async (event) => {
    const after = event.data.after.val();
    if (!after)
        return;
    // Only process pending commands
    if (after.status !== "pending")
        return;
    const { marketId, region, outcome, resolvedAt, issuedBy, } = after;
    firebase_functions_1.logger.info(`[AdminResolve] Processing command ${event.params.commandId}`, { marketId, region, outcome });
    try {
        const result = await (0, ingestResolution_1.ingestResolution)({
            marketId,
            region,
            outcome,
            resolvedAt,
            source: "manual",
            resolvedBy: issuedBy !== null && issuedBy !== void 0 ? issuedBy : "admin",
        });
        await event.data.after.ref.update({
            status: "done",
            resolutionId: result.resolutionId,
            completedAt: Date.now(),
        });
        firebase_functions_1.logger.info(`[AdminResolve] Completed ${marketId} → ${outcome}`);
    }
    catch (err) {
        firebase_functions_1.logger.error("[AdminResolve] FAILED", err);
        await event.data.after.ref.update({
            status: "error",
            error: err.message,
            failedAt: Date.now(),
        });
    }
});
//# sourceMappingURL=adminResolveWatcher.js.map