/**
 * Discord Alerts for Cloud Functions
 *
 * Add this file to functions/src/modules/discord-alerts.ts
 * Then import and use in unified-ingestion.ts
 */
/**
 * Post alert to Discord
 */
export declare function postDiscordAlert(title: string, message: string, color?: number): Promise<void>;
/**
 * Alert colors
 */
export declare const AlertColor: {
    RED: number;
    ORANGE: number;
    GREEN: number;
    BLUE: number;
};
/**
 * Pre-formatted alert helpers
 */
export declare function alertCritical(title: string, details: object): Promise<void>;
export declare function alertWarning(title: string, details: object): Promise<void>;
export declare function alertSuccess(title: string, message: string): Promise<void>;
//# sourceMappingURL=discord-alerts.d.ts.map