import { onRequest } from "firebase-functions/v2/https";
import { getDatabase } from "firebase-admin/database";
import { mapAssessment } from "../mappers/assessmentMappers";

/**
 * GET /v1/assessments/{id}
 * Returns the latest revision of an assessment stream.
 *
 * Assessment IDs represent streams, not revisions.
 */
export const getAssessment = onRequest(async (req, res) => {
  const assessmentId = req.params[0] || req.path.split("/").pop();

  if (!assessmentId) {
    res.status(400).json({
      apiVersion: "v1",
      requestId: req.headers["x-request-id"] ?? null,
      error: {
        code: "INVALID_ARGUMENT",
        message: "assessmentId is required"
      }
    });
    return;
  }

  // Expected format: asmt_<region>_<marketId>
  const parts = assessmentId.replace("asmt_", "").split("_");
  if (parts.length < 2) {
    res.status(400).json({
      apiVersion: "v1",
      requestId: req.headers["x-request-id"] ?? null,
      error: {
        code: "INVALID_ARGUMENT",
        message: "Invalid assessmentId format"
      }
    });
    return;
  }

  const region = parts.shift()!;
  const marketId = parts.join("_");

  const snap = await getDatabase()
    .ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`)
    .once("value");

  if (!snap.exists()) {
    res.status(404).json({
      apiVersion: "v1",
      requestId: req.headers["x-request-id"] ?? null,
      error: {
        code: "NOT_FOUND",
        message: "Assessment not found"
      }
    });
    return;
  }

  const assessment = mapAssessment(snap.val(), region, marketId);

  res.json({
    apiVersion: "v1",
    requestId: req.headers["x-request-id"] ?? null,
    data: assessment
  });
});
