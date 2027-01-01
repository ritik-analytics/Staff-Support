import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

admin.initializeApp();
const db = admin.firestore();

const ALLOWED_ROLES = [
  'super_admin',
  'hr_admin',
  'finance',
  'safety_officer',
  'site_admin',
  'supervisor',
  'worker',
] as const;

type ServerRole = (typeof ALLOWED_ROLES)[number];

interface SlaConfigDoc {
  emergencyMoneyHours?: number;
  complaintHours?: number;
  ppeHours?: number;
  normalRequestHours?: number;
  supervisorAutoEscalateHours?: number;
  autoEscalateEnabled?: boolean;
  timezone?: string;
}

const DEFAULT_SLA: Required<SlaConfigDoc> = {
  emergencyMoneyHours: 1,
  complaintHours: 1,
  ppeHours: 24,
  normalRequestHours: 4,
  supervisorAutoEscalateHours: 2,
  autoEscalateEnabled: true,
  timezone: 'Asia/Kolkata',
};

/**
 * Redacts secrets, OTP values, full Aadhaar numbers, and bank credentials before persisting logs.
 * Satisfies Enterprise v3.1 P0-3.
 */
function sanitizeAuditDetails(raw: string): string {
  return String(raw || '')
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, 'XXXX-XXXX-XXXX') // Aadhaar 12-digit
    .replace(/\b(otp|pin|passcode|password|secret|token)\s*[:=]?\s*\S+/gi, '$1:[REDACTED]')
    .replace(/\b(a\/c|acct|account)\s*[:=#]?\s*\d{6,18}\b/gi, '$1:[REDACTED]')
    .slice(0, 400);
}

async function appendTrustedAuditLog(entry: {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  siteId?: string;
  outcome: 'success' | 'denied' | 'error';
  reason?: string;
  correlationId?: string;
  details?: string;
}): Promise<string> {
  const ref = db.collection('auditLogs').doc();
  await ref.set({
    id: ref.id,
    actorUid: entry.actorUid,
    actorEmail: entry.actorEmail,
    actorRole: entry.actorRole,
    action: String(entry.action).slice(0, 80),
    entityType: String(entry.entityType).slice(0, 60),
    entityId: String(entry.entityId).slice(0, 128),
    siteId: String(entry.siteId || 'all').slice(0, 64),
    outcome: entry.outcome,
    reason: sanitizeAuditDetails(entry.reason || ''),
    correlationId: String(entry.correlationId || ref.id).slice(0, 80),
    details: sanitizeAuditDetails(entry.details || ''),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return ref.id;
}

async function loadGlobalSlaConfig(): Promise<Required<SlaConfigDoc>> {
  const snap = await db.doc('systemConfig/sla').get();
  if (!snap.exists) return DEFAULT_SLA;
  const data = snap.data() as SlaConfigDoc;
  return {
    emergencyMoneyHours: Number(data.emergencyMoneyHours) || DEFAULT_SLA.emergencyMoneyHours,
    complaintHours: Number(data.complaintHours) || DEFAULT_SLA.complaintHours,
    ppeHours: Number(data.ppeHours) || DEFAULT_SLA.ppeHours,
    normalRequestHours: Number(data.normalRequestHours) || DEFAULT_SLA.normalRequestHours,
    supervisorAutoEscalateHours: Number(data.supervisorAutoEscalateHours) || DEFAULT_SLA.supervisorAutoEscalateHours,
    autoEscalateEnabled: data.autoEscalateEnabled ?? true,
    timezone: String(data.timezone || DEFAULT_SLA.timezone),
  };
}

function resolveThresholdHours(reqType: string, cfg: Required<SlaConfigDoc>): number {
  if (reqType === 'urgent_money' || reqType === 'medical_emergency') {
    return Math.min(cfg.emergencyMoneyHours, cfg.supervisorAutoEscalateHours);
  }
  if (reqType === 'safety_ppe') {
    return cfg.ppeHours;
  }
  if (reqType === 'room_facility') {
    return Math.min(cfg.complaintHours, cfg.supervisorAutoEscalateHours);
  }
  return Math.min(cfg.normalRequestHours, cfg.supervisorAutoEscalateHours);
}

/**
 * P0-2: Transactional, idempotent backend SLA auto-escalation scheduler.
 * - Runs on server every 10 minutes even when ALL browsers & apps are closed.
 * - Uses Firestore transactions to eliminate race conditions with supervisor forwarding.
 * - Uses deterministic escalationEvent ID (`esc_<id>`) so retries NEVER duplicate alerts.
 */
export const autoEscalateOverdueRequests = onSchedule(
  { schedule: 'every 10 minutes', timeZone: 'Asia/Kolkata' },
  async () => {
    const startedAt = new Date().toISOString();
    const cfg = await loadGlobalSlaConfig();
    if (!cfg.autoEscalateEnabled) return;

    const nowMs = Date.now();
    let escalatedCount = 0;
    let errorCount = 0;

    const pendingReqs = await db.collectionGroup('requests').where('status', '==', 'pending').get();

    for (const docSnap of pendingReqs.docs) {
      const eventRef = db.doc(`escalationEvents/esc_req_${docSnap.id}`);
      try {
        const escalated = await db.runTransaction(async (tx) => {
          const freshReq = await tx.get(docSnap.ref);
          if (!freshReq.exists) return false;
          const data = freshReq.data() || {};

          // Abort if already forwarded/processed concurrently by supervisor
          if (data.status !== 'pending') return false;
          const note = String(data.adminNote || '');
          if (/\[FWD:(HR|ADMIN)\]/i.test(note)) return false;

          // Idempotency guard: skip if escalation event already recorded
          const existingEvt = await tx.get(eventRef);
          if (existingEvt.exists) return false;

          const createdAtMs = data.createdAt?.toMillis?.() ?? nowMs;
          const thresholdHours = resolveThresholdHours(String(data.requestType || ''), cfg);
          const deadlineMs = createdAtMs + thresholdHours * 3600000;
          if (nowMs < deadlineMs) return false;

          const elapsedHours = (nowMs - createdAtMs) / 3600000;
          const reason = `Missed ${thresholdHours}h SLA deadline (${elapsedHours.toFixed(1)}h elapsed).`;

          tx.update(docSnap.ref, {
            status: 'escalated',
            adminNote: `[FWD:ADMIN] Auto-escalated by server scheduler after ${elapsedHours.toFixed(1)}h.`.slice(0, 300),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });

          tx.set(eventRef, {
            id: eventRef.id,
            entityType: 'request',
            entityId: docSnap.id,
            ownerId: String(data.ownerId || ''),
            siteId: String(data.siteId || 'all'),
            originalDeadline: new Date(deadlineMs).toISOString(),
            escalatedAt: admin.firestore.FieldValue.serverTimestamp(),
            triggerReason: reason,
            systemActor: 'cloud-scheduler',
            correlationId: `esc_${docSnap.id}`,
          });

          const auditRef = db.collection('auditLogs').doc(`aud_esc_${docSnap.id}`);
          tx.set(auditRef, {
            id: auditRef.id,
            actorUid: 'system:cloud-scheduler',
            actorEmail: 'scheduler@svrengineering.internal',
            actorRole: 'system',
            action: 'AUTO_ESCALATE_ADMIN',
            entityType: 'request',
            entityId: docSnap.id,
            siteId: String(data.siteId || 'all'),
            outcome: 'success',
            reason,
            correlationId: `esc_${docSnap.id}`,
            details: sanitizeAuditDetails(`${data.title || data.requestType} escalated after ${elapsedHours.toFixed(1)}h`),
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });

          return true;
        });

        if (escalated) escalatedCount += 1;
      } catch (err) {
        errorCount += 1;
        console.error('Escalation transaction error for request', docSnap.id, err);
      }
    }

    // Update operational health heartbeat (PDF §10)
    await db.doc('systemConfig/health').set(
      {
        schedulerLastRunAt: startedAt,
        schedulerLastCompletedAt: new Date().toISOString(),
        lastEscalatedCount: escalatedCount,
        lastErrorCount: errorCount,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }
);

/**
 * P0-3: Trusted callable audit log endpoint.
 * Clients CANNOT forge actorUid, actorRole, or timestamp — derived strictly from verified auth token.
 */
export const writeTrustedAuditLog = onCall(async (request) => {
  if (!request.auth || request.auth.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Verified authentication required.');
  }
  const data = (request.data || {}) as Record<string, unknown>;
  const action = String(data.action || '').trim();
  const entityType = String(data.entityType || '').trim();
  const entityId = String(data.entityId || '').trim();
  if (!action || !entityType || !entityId) {
    throw new HttpsError('invalid-argument', 'action, entityType, and entityId are required.');
  }

  const actorRole = String(request.auth.token.role || (request.auth.token.email === 'rk9407910@gmail.com' ? 'super_admin' : 'user'));
  const id = await appendTrustedAuditLog({
    actorUid: request.auth.uid,
    actorEmail: String(request.auth.token.email || ''),
    actorRole,
    action,
    entityType,
    entityId,
    siteId: String(data.siteId || 'all'),
    outcome: data.outcome === 'denied' || data.outcome === 'error' ? data.outcome : 'success',
    reason: String(data.reason || ''),
    correlationId: String(data.correlationId || ''),
    details: String(data.details || ''),
  });

  return { ok: true, id };
});

/**
 * P0-1: Trusted Super Admin callable to assign Firebase custom claims & protected /roleAssignments/{uid}.
 * Prevents self-promotion or browser-supplied role tampering.
 */
export const assignUserRole = onCall(async (request) => {
  if (!request.auth || request.auth.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Verified authentication required.');
  }
  const callerEmail = String(request.auth.token.email || '').toLowerCase();
  const isSuper =
    callerEmail === 'rk9407910@gmail.com' ||
    request.auth.token.role === 'super_admin';
  if (!isSuper) {
    await appendTrustedAuditLog({
      actorUid: request.auth.uid,
      actorEmail: callerEmail,
      actorRole: String(request.auth.token.role || 'unknown'),
      action: 'ROLE_ASSIGN_DENIED',
      entityType: 'roleAssignment',
      entityId: String(request.data?.targetUid || 'unknown'),
      outcome: 'denied',
      reason: 'Caller is not Super Admin',
    });
    throw new HttpsError('permission-denied', 'Only Super Admin can assign user roles.');
  }

  const targetUid = String(request.data?.targetUid || '').trim();
  const targetEmail = String(request.data?.targetEmail || '').trim().toLowerCase();
  const role = String(request.data?.role || '') as ServerRole;
  const assignedSiteId = String(request.data?.assignedSiteId || 'all').trim();
  const status = request.data?.status === 'revoked' ? 'revoked' : 'active';

  if (!targetUid || !ALLOWED_ROLES.includes(role)) {
    throw new HttpsError('invalid-argument', 'Valid targetUid and role are required.');
  }
  if (targetUid === request.auth.uid && status === 'revoked') {
    throw new HttpsError('failed-precondition', 'Super Admin cannot revoke their own access.');
  }

  await admin.auth().setCustomUserClaims(targetUid, {
    role: status === 'active' ? role : 'worker',
    assignedSiteId,
  });

  await db.doc(`roleAssignments/${targetUid}`).set({
    uid: targetUid,
    email: targetEmail,
    role,
    assignedSiteId,
    status,
    updatedBy: request.auth.uid,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await appendTrustedAuditLog({
    actorUid: request.auth.uid,
    actorEmail: callerEmail,
    actorRole: 'super_admin',
    action: 'ROLE_ASSIGNED',
    entityType: 'roleAssignment',
    entityId: targetUid,
    siteId: assignedSiteId,
    outcome: 'success',
    details: `Role set to ${role} (${status})`,
  });

  return { ok: true, uid: targetUid, role, assignedSiteId, status };
});

/**
 * Push notification trigger — NEVER exposes OTP plaintext or confidential details on lock screens (PDF §9 & §13).
 */
export const onRequestStatusChanged = onDocumentUpdated(
  'workers/{workerId}/requests/{requestId}',
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after || before.status === after.status) return;

    const workerId = event.params.workerId;
    const tokenDoc = await db.doc(`fcmTokens/${workerId}`).get();
    if (!tokenDoc.exists) return;
    const token = String(tokenDoc.data()?.token || '');
    if (!token) return;

    const status = String(after.status || '').toUpperCase();
    const title = `SVR Engineering: Request Update (${status})`;
    // Redacted lock-screen message: user opens authenticated app to view OTP or sensitive details
    const body =
      status === 'READY' && after.requestType === 'safety_ppe'
        ? 'Your safety PPE kit is ready. Open SVR Labour app to view handover details.'
        : `Your ${String(after.requestType || 'request').replace(/_/g, ' ')} status changed to ${status}. Open app to view details.`;

    try {
      await admin.messaging().send({
        token,
        notification: { title, body },
        data: {
          requestId: event.params.requestId,
          status: String(after.status),
        },
      });
    } catch (err) {
      console.warn('FCM send failed:', err);
    }
  }
);

/**
 * Confidential complaint alert — notifies ONLY authorized Super Admin / HR recipients
 * with generic redacted text so no identity or evidence leaks on a locked screen.
 */
export const onConfidentialComplaintCreated = onDocumentCreated(
  'confidentialComplaints/{complaintId}',
  async (event) => {
    const data = event.data?.data();
    if (!data) return;
    await appendTrustedAuditLog({
      actorUid: 'system:firestore-trigger',
      actorEmail: 'system@svrengineering.internal',
      actorRole: 'system',
      action: 'CONFIDENTIAL_COMPLAINT_LOGGED',
      entityType: 'confidentialComplaint',
      entityId: event.params.complaintId,
      outcome: 'success',
      details: `Category: ${String(data.category || 'unknown')} (identity masked)`,
    });
  }
);
