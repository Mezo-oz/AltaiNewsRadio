import { onRequest } from "firebase-functions/v2/https";
import { logger, getDb, handleCors } from "../context";
import { defineSecret } from "firebase-functions/params";

import type { IngestionRun } from "../core/types";
import { SOURCE_REGISTRY } from "../sources/sourceRegistry";
import { TELEGRAM_CHANNELS } from "../sources/telegramRegistry";

import {
  ingestFromRSS,
  ingestFromList,
  ingestFromTelegram
} from "../runners";

// -----------------------------------------------------------------------------
// Secrets
// -----------------------------------------------------------------------------
const API_ADMIN_KEY = defineSecret("API_ADMIN_KEY");

// -----------------------------------------------------------------------------
// Admin auth
// -----------------------------------------------------------------------------
function requireAdmin(req: any): void {
  const providedKey =
    req.headers["x-admin-key"] ||
    req.headers["authorization"]?.replace("Bearer ", "");

  const adminKey = API_ADMIN_KEY.value();

  if (!adminKey || String(providedKey) !== adminKey) {
    throw new Error("Unauthorized (admin key required)");
  }
}

/**
 * Manual trigger for any source
 *
 * SECURITY:
 * - Admin-only
 * - Write + resource intensive
 */
export const ingest = onRequest(
  {
    cors: true,
    memory: "1GiB",
    timeoutSeconds: 540,
    secrets: [API_ADMIN_KEY],
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      // 🔐 ADMIN GATE (P0 FIX)
      requireAdmin(req);

      const source = (req.query.source as string) || req.body?.source;
      const limit = parseInt(req.query.limit as string) || 10;

      if (!source) {
        res.status(400).json({
          error: "Missing source parameter",
          availableSources: {
            rss: Object.entries(SOURCE_REGISTRY)
              .filter(([_, c]) => c.rssUrl)
              .map(([d]) => d),
            list: Object.entries(SOURCE_REGISTRY)
              .filter(([_, c]) => c.listUrl)
              .map(([d]) => d),
            telegram: Object.keys(TELEGRAM_CHANNELS),
          },
        });
        return;
      }

      let run: IngestionRun;

      if (source === "telegram" || TELEGRAM_CHANNELS[source]) {
        run = await ingestFromTelegram(
          source === "telegram" ? undefined : [source]
        );
      } else if (SOURCE_REGISTRY[source]?.rssUrl) {
        run = await ingestFromRSS(source, limit);
      } else if (SOURCE_REGISTRY[source]?.listUrl) {
        run = await ingestFromList(source, limit);
      } else {
        res.status(400).json({ error: `Unknown source: ${source}` });
        return;
      }

      res.json({
        success: true,
        run: {
          id: run.id,
          source: run.source,
          duration: `${
            ((run.completedAt || Date.now()) - run.startedAt) / 1000
          }s`,
          stats: run.stats,
          errors: run.errors.length > 0 ? run.errors : undefined,
        },
      });
    } catch (error: any) {
      logger.error("[Ingest] Error:", error);
      res.status(401).json({ error: error.message });
    }
  }
);
