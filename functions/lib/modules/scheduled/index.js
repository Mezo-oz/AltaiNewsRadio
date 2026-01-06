"use strict";
/**
 * SCHEDULED FUNCTIONS
 *
 * Cloud Functions triggered on schedule.
 * FIX #6: Includes cost ceiling with cursor.
 *
 * @version 1.1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSchedulerProgress = exports.getMaxMarketsPerRun = exports.getNextBatch = exports.getActiveMarkets = exports.resetCursor = exports.saveCursor = exports.getCursor = exports.getSchedulerStatus = exports.resetSchedulerCursor = exports.retrySkippedAssessments = exports.runDailySnapshot = exports.runScheduledAssessments = void 0;
var assessment_scheduler_1 = require("./assessment-scheduler");
Object.defineProperty(exports, "runScheduledAssessments", { enumerable: true, get: function () { return assessment_scheduler_1.runScheduledAssessments; } });
Object.defineProperty(exports, "runDailySnapshot", { enumerable: true, get: function () { return assessment_scheduler_1.runDailySnapshot; } });
Object.defineProperty(exports, "retrySkippedAssessments", { enumerable: true, get: function () { return assessment_scheduler_1.retrySkippedAssessments; } });
Object.defineProperty(exports, "resetSchedulerCursor", { enumerable: true, get: function () { return assessment_scheduler_1.resetSchedulerCursor; } });
Object.defineProperty(exports, "getSchedulerStatus", { enumerable: true, get: function () { return assessment_scheduler_1.getSchedulerStatus; } });
var scheduler_cursor_1 = require("./scheduler-cursor");
Object.defineProperty(exports, "getCursor", { enumerable: true, get: function () { return scheduler_cursor_1.getCursor; } });
Object.defineProperty(exports, "saveCursor", { enumerable: true, get: function () { return scheduler_cursor_1.saveCursor; } });
Object.defineProperty(exports, "resetCursor", { enumerable: true, get: function () { return scheduler_cursor_1.resetCursor; } });
Object.defineProperty(exports, "getActiveMarkets", { enumerable: true, get: function () { return scheduler_cursor_1.getActiveMarkets; } });
Object.defineProperty(exports, "getNextBatch", { enumerable: true, get: function () { return scheduler_cursor_1.getNextBatch; } });
Object.defineProperty(exports, "getMaxMarketsPerRun", { enumerable: true, get: function () { return scheduler_cursor_1.getMaxMarketsPerRun; } });
Object.defineProperty(exports, "getSchedulerProgress", { enumerable: true, get: function () { return scheduler_cursor_1.getSchedulerProgress; } });
//# sourceMappingURL=index.js.map