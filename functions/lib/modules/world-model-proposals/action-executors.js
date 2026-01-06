"use strict";
/**
 * WORLD MODEL - ACTION EXECUTORS
 *
 * Individual action executors for world model modifications.
 * Called by promotion-executor when a proposal is promoted.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeAddActor = executeAddActor;
exports.executeUpdateActor = executeUpdateActor;
exports.executeAssignRole = executeAssignRole;
exports.executeRevokeRole = executeRevokeRole;
exports.executeAction = executeAction;
// ═══════════════════════════════════════════════════════════════════════════════
// ACTOR ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════
async function executeAddActor(db, action, country) {
    try {
        const path = `world_model/actors/${country}/${action.actorId}`;
        const existing = await db.ref(path).once('value');
        if (existing.exists()) {
            return {
                success: true,
                action: 'ADD_ACTOR',
                targetPath: path,
                error: 'Actor already exists (skipped)'
            };
        }
        const actorData = Object.assign(Object.assign({}, action.data), { id: action.actorId, createdAt: new Date().toISOString(), createdBy: 'world_model_promotion' });
        await db.ref(path).set(actorData);
        return { success: true, action: 'ADD_ACTOR', targetPath: path };
    }
    catch (error) {
        return { success: false, action: 'ADD_ACTOR', error: error.message };
    }
}
async function executeUpdateActor(db, action, country) {
    try {
        const path = `world_model/actors/${country}/${action.actorId}`;
        const existing = await db.ref(path).once('value');
        if (!existing.exists()) {
            return {
                success: false,
                action: 'UPDATE_ACTOR',
                error: `Actor ${action.actorId} not found`
            };
        }
        const updates = Object.assign(Object.assign({}, action.updates), { updatedAt: new Date().toISOString(), updatedBy: 'world_model_promotion' });
        await db.ref(path).update(updates);
        return { success: true, action: 'UPDATE_ACTOR', targetPath: path };
    }
    catch (error) {
        return { success: false, action: 'UPDATE_ACTOR', error: error.message };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// ROLE ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════
async function executeAssignRole(db, action, country) {
    try {
        // Update actor's current role
        const actorPath = `world_model/actors/${country}/${action.actorId}`;
        await db.ref(actorPath).update({
            currentRole: action.role,
            currentOrganization: action.organizationId,
            roleStartDate: action.startDate,
            isActingRole: action.isActing || false,
            updatedAt: new Date().toISOString()
        });
        // Add to role history
        const historyPath = `world_model/role_history/${country}/${action.actorId}/${Date.now()}`;
        await db.ref(historyPath).set({
            role: action.role,
            organizationId: action.organizationId,
            startDate: action.startDate,
            isActing: action.isActing || false,
            confidence: action.confidence,
            assignedAt: new Date().toISOString()
        });
        // Update institution if it exists
        const instPath = `world_model/institutions/${country}/${action.organizationId}`;
        const instSnap = await db.ref(instPath).once('value');
        if (instSnap.exists()) {
            const roleField = action.isActing ? 'actingHead' : 'head';
            await db.ref(instPath).update({
                [roleField]: action.actorId,
                updatedAt: new Date().toISOString()
            });
        }
        return { success: true, action: 'ASSIGN_ROLE', targetPath: actorPath };
    }
    catch (error) {
        return { success: false, action: 'ASSIGN_ROLE', error: error.message };
    }
}
async function executeRevokeRole(db, action, country) {
    try {
        const actorPath = `world_model/actors/${country}/${action.actorId}`;
        // Clear actor's current role if it matches
        const actorSnap = await db.ref(actorPath).once('value');
        if (actorSnap.exists()) {
            const actor = actorSnap.val();
            if (actor.currentOrganization === action.organizationId) {
                await db.ref(actorPath).update({
                    currentRole: null,
                    currentOrganization: null,
                    roleEndDate: action.endDate,
                    updatedAt: new Date().toISOString()
                });
            }
        }
        // Add end date to role history
        const historyPath = `world_model/role_history/${country}/${action.actorId}`;
        const historySnap = await db.ref(historyPath)
            .orderByChild('organizationId')
            .equalTo(action.organizationId)
            .limitToLast(1)
            .once('value');
        if (historySnap.exists()) {
            historySnap.forEach((child) => {
                child.ref.update({
                    endDate: action.endDate,
                    revokedAt: new Date().toISOString(),
                    reason: action.reason
                });
            });
        }
        return { success: true, action: 'REVOKE_ROLE', targetPath: actorPath };
    }
    catch (error) {
        return { success: false, action: 'REVOKE_ROLE', error: error.message };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// ACTION DISPATCHER
// ═══════════════════════════════════════════════════════════════════════════════
async function executeAction(db, action, country) {
    switch (action.action) {
        case 'ADD_ACTOR':
            return executeAddActor(db, action, country);
        case 'UPDATE_ACTOR':
            return executeUpdateActor(db, action, country);
        case 'ASSIGN_ROLE':
            return executeAssignRole(db, action, country);
        case 'REVOKE_ROLE':
            return executeRevokeRole(db, action, country);
        default:
            return {
                success: false,
                action: action.action,
                error: `Action type ${action.action} not yet implemented`
            };
    }
}
//# sourceMappingURL=action-executors.js.map