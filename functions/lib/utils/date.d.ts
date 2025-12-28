/**
 * Date utilities for newsletter scheduling
 */
/**
 * Get ISO week string in format YYYY-WW
 * Used for preventing duplicate newsletter sends
 */
export declare function getISOWeek(date?: Date): string;
/**
 * Get start of current week (Monday 00:00 UTC)
 */
export declare function getWeekStart(date?: Date): Date;
/**
 * Get date N days ago
 */
export declare function daysAgo(n: number): Date;
//# sourceMappingURL=date.d.ts.map