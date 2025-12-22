export interface BaseResource {
  id: string;
  // ISO 8601 timestamp string (UTC).
  // Note: internal system uses unix ms timestamps; API mappers normalize to ISO for consumers.
  createdAt: string;

  // ISO 8601 timestamp string (UTC).
  updatedAt: string;
  schemaVersion: number;
}

// yes/no probabilities are expected to sum to ~1.0.
// Constraint is enforced at generation time, not at the type level,
// to preserve flexibility and backward compatibility.
export interface AssessmentProbability {
  yes: number;
  no: number;
  model: string;
  calibrationBand?: string;
}

export interface MarketReference {
  impliedYes: number;
  deltaYes: number;
}

export interface Assessment extends BaseResource {
  marketId: string;
  regionId: string;
  revision: number;
  probability: AssessmentProbability;
  marketReference?: MarketReference;
}
