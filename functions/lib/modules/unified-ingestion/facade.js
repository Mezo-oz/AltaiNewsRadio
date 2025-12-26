"use strict";
// unified-ingestion/facade.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.alertIngestionFailure = alertIngestionFailure;
exports.logIngestionRun = logIngestionRun;
const context_1 = require("./context");
// ============================================================
// ALERTING
// ============================================================
async function alertIngestionFailure(category, reason, details) {
    const db = (0, context_1.getDb)();
    const alert = {
        category,
        reason,
        details,
        timestamp: Date.now(),
        status: 'unresolved'
    };
    await db.ref(`alerts/ingestion/${Date.now()}`).set(alert);
    context_1.logger.error(`[ALERT] Ingestion failure: ${category} - ${reason}`, details);
}
// ============================================================
// RUN LOGGING
// ============================================================
async function logIngestionRun(run) {
    const db = (0, context_1.getDb)();
    await db.ref(`ingestion_runs/${run.id}`).set(run);
    await db.ref(`ingestion_runs/latest/${run.source}`).set(run);
}
//# sourceMappingURL=facade.js.map