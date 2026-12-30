import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';

admin.initializeApp();
const db = admin.firestore();

interface SlaConfigDoc {
  emergencyMoneyHours?: number;
  complaintHours?: number;
  ppeHours?: number;
  normalRequestHours?: number;
  supervisorAutoEscalateHours?: number;
  autoEscalateEnabled?: boolean;
}

const DEFAULT_SLA: Required<SlaConfigDoc> = {
  emergencyMoneyHours: 1,
  complaintHours: 1,
  ppeHours: 24,
  normalRequestHours: 4,
  supervisorAutoEscalateHours: 2,
  autoEscalateEnabled: true,
};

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
 * Server-side scheduler: checks every 10 minutes for pending requests & open complaints
 * exceeding configured SLA deadlines (default 1h emergency/complaint, 2h supervisor
 * non-forward, 4h normal, 24h PPE) and auto-escalates them to Admin with immutable audit logs.
 */
export const autoEscalateOverdueRequests = onSchedule('every 10 minutes', async () => {
  const cfg = await loadGlobalSlaConfig();
  if (!cfg.autoEscalateEnabled) return;

  const nowMs = Date.now();
  const pendingReqs = await db.collectionGroup('requests').where('status', '==', 'pending').get();
  const batch = db.batch();
  let escalatedCount = 0;

  for (const docSnap of pendingReqs.docs) {
    const data = docSnap.data();
    const createdAt = data.createdAt?.toMillis?.() ?? nowMs;
    const elapsedHours = (nowMs - createdAt) / 3600000;
    const note = String(data.adminNote || '');
    const alreadyForwarded = /\[FWD:(HR|ADMIN)\]/i.test(note);
    const thresholdHours = resolveThresholdHours(String(data.requestType || ''), cfg);

    if (!alreadyForwarded && elapsedHours >= thresholdHours) {
      batch.update(docSnap.ref, {
        status: 'escalated',
        adminNote: `[FWD:ADMIN] Auto-escalated by server scheduler after ${elapsedHours.toFixed(1)}h (SLA ${thresholdHours}h).`.slice(0, 300),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      const auditRef = db.collection('auditLogs').doc();
      batch.set(auditRef, {
        id: auditRef.id,
        timestamp: new Date().toISOString(),
        actor: 'Server SLA Scheduler',
        role: 'system',
        action: 'AUTO_ESCALATE_ADMIN',
        entityType: 'request',
        entityId: docSnap.id,
        details: `${data.title || data.requestType} auto-escalated after ${elapsedHours.toFixed(1)}h`,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      escalatedCount += 1;
    }
  }

  const openComplaints = await db.collectionGroup('complaints').where('status', '==', 'open').get();
  for (const cmpSnap of openComplaints.docs) {
    const data = cmpSnap.data();
    const createdAt = data.createdAt?.toMillis?.() ?? nowMs;
    const elapsedHours = (nowMs - createdAt) / 3600000;
    const threshold = Math.min(Number(data.slaHours) || cfg.complaintHours, cfg.supervisorAutoEscalateHours);
    if (elapsedHours >= threshold) {
      batch.update(cmpSnap.ref, {
        status: 'escalated',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      escalatedCount += 1;
    }
  }

  if (escalatedCount > 0) {
    await batch.commit();
  }
});

/**
 * Firestore trigger: dispatches real Firebase Cloud Messaging (FCM) push notifications
 * to workers when a request status changes (approved, rejected, ready OTP, escalated).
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
    const title = `SVR Engineering: ${after.title || 'Request'} (${status})`;
    const body =
      status === 'READY' && after.otpCode
        ? `Ready for pickup! Confirm in app with OTP ${after.otpCode}.`
        : String(after.adminNote || `Your request status updated to ${status}.`).slice(0, 180);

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
