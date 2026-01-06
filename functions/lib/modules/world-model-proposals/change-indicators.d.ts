/**
 * WORLD MODEL - STRUCTURAL CHANGE INDICATORS
 *
 * Keywords and detection functions for identifying structural changes in OSINT.
 *
 * @version 1.0.0
 */
import { WorldModelProposalType } from './types-enums';
export declare const APPOINTMENT_INDICATORS: {
    english: string[];
    russian: string[];
};
export declare const REMOVAL_INDICATORS: {
    english: string[];
    russian: string[];
};
export declare const REGIME_CHANGE_INDICATORS: {
    english: string[];
    russian: string[];
};
export declare const TERRITORIAL_INDICATORS: {
    english: string[];
    russian: string[];
};
export declare const PROVISIONAL_INDICATORS: {
    english: string[];
    russian: string[];
};
export declare function isProvisionalAppointment(text: string): boolean;
export declare function detectProposalType(text: string): WorldModelProposalType | null;
export declare function hasAppointmentIndicator(text: string): boolean;
export declare function hasRemovalIndicator(text: string): boolean;
export declare function hasRegimeChangeIndicator(text: string): boolean;
export declare function hasTerritorialIndicator(text: string): boolean;
//# sourceMappingURL=change-indicators.d.ts.map