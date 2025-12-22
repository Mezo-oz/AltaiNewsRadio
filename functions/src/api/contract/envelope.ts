export interface ApiEnvelope<T> {
  apiVersion: "v1";
  requestId: string;
  data: T;
}

export interface ApiErrorEnvelope {
  apiVersion: "v1";
  requestId: string;
  error: {
    code:
      | "UNAUTHENTICATED"
      | "FORBIDDEN"
      | "NOT_FOUND"
      | "INVALID_ARGUMENT"
      | "RATE_LIMITED"
      | "INTERNAL"
      | "UNAVAILABLE";
    message: string;
    details?: Record<string, unknown>;
  };
}
