/**
 * ASSESSMENT HARDENING - INTEGRITY SNAPSHOT
 *
 * Daily snapshot generation and storage.
 *
 * @version 1.0.0
 */
import { DailyIntegritySnapshot } from './types-snapshot';
export declare function generateDailySnapshot(): Promise<DailyIntegritySnapshot>;
export declare function saveSnapshot(snapshot: DailyIntegritySnapshot): Promise<void>;
export declare function getRecentSnapshots(days?: number): Promise<DailyIntegritySnapshot[]>;
export declare function formatSnapshotForLog(snapshot: DailyIntegritySnapshot): string;
//# sourceMappingURL=integrity-snapshot.d.ts.map