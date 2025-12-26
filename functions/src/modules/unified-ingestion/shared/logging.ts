import { getDb } from "../context";
import { logger } from "firebase-functions";
import type { IngestionRun } from "../core/types";

export async function logIngestionRun(run: IngestionRun): Promise<void> {
  const db = getDb();
  await db.ref(`ingestion_runs/${run.id}`).set(run);
  await db.ref(`ingestion_runs/latest/${run.source}`).set(run);
}

export async function alertIngestionFailure(
  category: string,
  reason: string,
  details: any
): Promise<void> {
  const db = getDb();
  const alert = {
    category,
    reason,
    details,
    timestamp: Date.now(),
    status: "unresolved",
  };
  await db.ref(`alerts/ingestion/${Date.now()}`).set(alert);
  logger.error(`[ALERT] Ingestion failure: ${category} - ${reason}`, details);
}
