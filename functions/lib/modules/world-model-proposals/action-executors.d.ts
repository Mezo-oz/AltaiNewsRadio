/**
 * WORLD MODEL - ACTION EXECUTORS
 *
 * Individual action executors for world model modifications.
 * Called by promotion-executor when a proposal is promoted.
 *
 * @version 1.0.0
 */
import { AddActorAction, UpdateActorAction, AssignRoleAction, RevokeRoleAction, PreparedAction } from './types-actions';
export interface ActionExecutionResult {
    success: boolean;
    action: string;
    targetPath?: string;
    error?: string;
}
export declare function executeAddActor(db: any, action: AddActorAction, country: string): Promise<ActionExecutionResult>;
export declare function executeUpdateActor(db: any, action: UpdateActorAction, country: string): Promise<ActionExecutionResult>;
export declare function executeAssignRole(db: any, action: AssignRoleAction, country: string): Promise<ActionExecutionResult>;
export declare function executeRevokeRole(db: any, action: RevokeRoleAction, country: string): Promise<ActionExecutionResult>;
export declare function executeAction(db: any, action: PreparedAction, country: string): Promise<ActionExecutionResult>;
//# sourceMappingURL=action-executors.d.ts.map