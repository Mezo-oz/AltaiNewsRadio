/**
 * LEARNING CONTROLLER (STUB)
 *
 * This file is intentionally inert.
 * No learning occurs in V1 / V1.1.
 */

import { LearningInput, LearningResult } from "./types";
import { LEARNING_MODE } from "./flags";

export function applyLearning(
  _input: LearningInput
): LearningResult {
  return {
    applied: false,
    reason: `Learning disabled (mode=${LEARNING_MODE})`,
  };
}
