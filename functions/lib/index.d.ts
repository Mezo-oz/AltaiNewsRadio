/**
 * MAIN INDEX.TS - Firebase Functions Entry Point
 *
 * ⚠️  V1 DEPLOY-SAFE VERSION
 *
 * This file has been trimmed to ONLY export the minimum functions needed
 * for v1 deploy. All other exports are commented out to prevent Firebase
 * from loading the entire dependency graph at cold start.
 *
 * RE-ENABLE EXPORTS POST-V1 ONCE DEPLOY IS STABLE.
 */
export { getSystemHealth, getPipelineAudit, recordHeartbeat } from './modules/health';
export { scheduledMtprotoIngestion } from './modules/unified-ingestion/schedulers/scheduledMtprotoIngestion';
export { ping, quickHealthCheck } from './modules/validation';
//# sourceMappingURL=index.d.ts.map