/**
 * PROPOSAL EMITTER TRIGGER
 *
 * FIX #3: Anti-thrash guards integrated.
 * Debounces proposal emission and skip retries.
 *
 * @version 1.1.0
 */
import * as functions from 'firebase-functions/v1';
/**
 * Fires when a new OSINT packet is created.
 * Path: osint_packets/{country}/packets/{packetId}
 *
 * FIX #3: Includes anti-thrash guards.
 */
export declare const onOsintPacketCreate: functions.CloudFunction<functions.database.DataSnapshot>;
//# sourceMappingURL=proposal-emitter.d.ts.map