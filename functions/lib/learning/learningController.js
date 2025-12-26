"use strict";
/**
 * LEARNING CONTROLLER (STUB)
 *
 * This file is intentionally inert.
 * No learning occurs in V1 / V1.1.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyLearning = applyLearning;
const flags_1 = require("./flags");
function applyLearning(_input) {
    return {
        applied: false,
        reason: `Learning disabled (mode=${flags_1.LEARNING_MODE})`,
    };
}
//# sourceMappingURL=learningController.js.map