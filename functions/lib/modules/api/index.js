"use strict";
/**
 * ADMIN API
 *
 * Callable Cloud Functions for admin/ops operations.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.acknowledgeAlertEndpoint = exports.listPromptsEndpoint = exports.activatePromptEndpoint = exports.createPromptEndpoint = exports.updateConfigEndpoint = exports.getConfigEndpoint = exports.getPendingProposalsEndpoint = exports.rejectProposalEndpoint = exports.approveProposalEndpoint = exports.promoteProposalEndpoint = void 0;
var admin_api_1 = require("./admin-api");
// Proposals
Object.defineProperty(exports, "promoteProposalEndpoint", { enumerable: true, get: function () { return admin_api_1.promoteProposalEndpoint; } });
Object.defineProperty(exports, "approveProposalEndpoint", { enumerable: true, get: function () { return admin_api_1.approveProposalEndpoint; } });
Object.defineProperty(exports, "rejectProposalEndpoint", { enumerable: true, get: function () { return admin_api_1.rejectProposalEndpoint; } });
Object.defineProperty(exports, "getPendingProposalsEndpoint", { enumerable: true, get: function () { return admin_api_1.getPendingProposalsEndpoint; } });
// Config
Object.defineProperty(exports, "getConfigEndpoint", { enumerable: true, get: function () { return admin_api_1.getConfigEndpoint; } });
Object.defineProperty(exports, "updateConfigEndpoint", { enumerable: true, get: function () { return admin_api_1.updateConfigEndpoint; } });
// Prompts
Object.defineProperty(exports, "createPromptEndpoint", { enumerable: true, get: function () { return admin_api_1.createPromptEndpoint; } });
Object.defineProperty(exports, "activatePromptEndpoint", { enumerable: true, get: function () { return admin_api_1.activatePromptEndpoint; } });
Object.defineProperty(exports, "listPromptsEndpoint", { enumerable: true, get: function () { return admin_api_1.listPromptsEndpoint; } });
// Alerts
Object.defineProperty(exports, "acknowledgeAlertEndpoint", { enumerable: true, get: function () { return admin_api_1.acknowledgeAlertEndpoint; } });
//# sourceMappingURL=index.js.map