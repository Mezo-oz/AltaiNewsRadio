"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logIngestionRun = logIngestionRun;
exports.alertIngestionFailure = alertIngestionFailure;
const context_1 = require("../context");
const firebase_functions_1 = require("firebase-functions");
async function logIngestionRun(run) {
    const db = (0, context_1.getDb)();
    await db.ref(`ingestion_runs/${run.id}`).set(run);
    await db.ref(`ingestion_runs/latest/${run.source}`).set(run);
}
async function alertIngestionFailure(category, reason, details) {
    const db = (0, context_1.getDb)();
    const alert = {
        category,
        reason,
        details,
        timestamp: Date.now(),
        status: "unresolved",
    };
    await db.ref(`alerts/ingestion/${Date.now()}`).set(alert);
    firebase_functions_1.logger.error(`[ALERT] Ingestion failure: ${category} - ${reason}`, details);
}
//# sourceMappingURL=logging.js.map