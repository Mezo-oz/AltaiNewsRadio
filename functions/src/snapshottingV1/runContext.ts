import { RunContextV1, GateSummaryV1, RunType } from "./types";
import { randomUUID } from "crypto";

export function buildRunContextV1(params: {
  runType: RunType;
  region: string;
  systemVersion: string;
  gates: GateSummaryV1;
}): RunContextV1 {
  return {
    schemaVersion: 1,
    runContextId: randomUUID(),
    runType: params.runType,
    region: params.region,
    evaluationTime: new Date().toISOString(),
    systemVersion: params.systemVersion,
    learningMode: "OFF",
    mlMode: "OFF",
    gates: params.gates,
    host: process.env.HOSTNAME,
    processId: String(process.pid),
  };
}
