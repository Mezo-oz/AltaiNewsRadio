import { ApiErrorCode } from "./errors";
export interface ApiErrorEnvelope {
    apiVersion: "v1";
    requestId: string;
    error: {
        code: ApiErrorCode;
        message: string;
        details?: Record<string, unknown>;
    };
}
//# sourceMappingURL=envelope.d.ts.map