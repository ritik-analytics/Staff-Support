import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  getMillis,
  type AttendanceRecord,
  type ConfidentialComplaint,
  type RequestStatus,
  type SalarySlip,
  type SiteRosterEntry,
  type SupervisorAssignment,
  type TeamLeaveSlot,
  type WorkerComplaint,
  type WorkerProfile,
  type WorkerRequest,
} from '../types';

export const ADMIN_EMAIL = 'rk9407910@gmail.com';

const cleanStr = (val: string, maxLen: number) => val.trim().slice(0, maxLen);

const makeSafeId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export function isAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

export function subscribeSupervisorAssignment(
  email: string,
  onChange: (assignment: SupervisorAssignment | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    onChange(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'supervisors', normalized),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange({
        id: snap.id,
        ...(snap.data() as Omit<SupervisorAssignment, 'id'>),
      });
    },
    (err) => {
      console.error('Supervisor assignment listener error:', err);
      onError?.(err);
      onChange(null);
    }
  );
}

export interface SiteWorkspaceCallbacks {
  onWorkers: (workers: WorkerProfile[]) => void;
  onRoster: (roster: SiteRosterEntry[]) => void;
  onAttendance: (items: AttendanceRecord[]) => void;
  onRequests: (items: WorkerRequest[]) => void;
  onComplaints: (items: WorkerComplaint[]) => void;
  onSalarySlips: (items: SalarySlip[]) => void;
  onTeamLeaves: (items: TeamLeaveSlot[]) => void;
  onError?: (err: unknown) => void;
}

export function subscribeSiteWorkspace(
  siteId: string,
  callbacks: SiteWorkspaceCallbacks
): Unsubscribe {
  if (!siteId) return () => {};

  const workerUnsubs = new Map<string, Unsubscribe[]>();
  const attByWorker = new Map<string, AttendanceRecord[]>();
  const reqByWorker = new Map<string, WorkerRequest[]>();
  const cmpByWorker = new Map<string, WorkerComplaint[]>();
  const slipByWorker = new Map<string, SalarySlip[]>();

  const emitAttendance = () => {
    const merged = Array.from(attByWorker.values()).flat();
    merged.sort((a, b) => b.date.localeCompare(a.date));
    callbacks.onAttendance(merged);
  };

  const emitRequests = () => {
    const merged = Array.from(reqByWorker.values()).flat();
    merged.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    callbacks.onRequests(merged);
  };

  const emitComplaints = () => {
    const merged = Array.from(cmpByWorker.values()).flat();
    merged.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    callbacks.onComplaints(merged);
  };

  const emitSlips = () => {
    const merged = Array.from(slipByWorker.values()).flat();
    merged.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    callbacks.onSalarySlips(merged);
  };

  const attachWorkerListeners = (uid: string) => {
    if (workerUnsubs.has(uid)) return;
    const list: Unsubscribe[] = [];

    list.push(
      onSnapshot(
        query(collection(db, 'workers', uid, 'attendance'), orderBy('date', 'desc'), limit(31)),
        (snap) => {
          attByWorker.set(
            uid,
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
          );
          emitAttendance();
        },
        (e) => console.error(`Worker ${uid} attendance listener error:`, e)
      )
    );

    list.push(
      onSnapshot(
        query(collection(db, 'workers', uid, 'requests'), orderBy('createdAt', 'desc'), limit(30)),
        (snap) => {
          reqByWorker.set(
            uid,
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkerRequest, 'id'>) }))
          );
          emitRequests();
        },
        (e) => console.error(`Worker ${uid} requests listener error:`, e)
      )
    );

    list.push(
      onSnapshot(
        query(collection(db, 'workers', uid, 'complaints'), orderBy('createdAt', 'desc'), limit(20)),
        (snap) => {
          cmpByWorker.set(
            uid,
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkerComplaint, 'id'>) }))
          );
          emitComplaints();
        },
        (e) => console.error(`Worker ${uid} complaints listener error:`, e)
      )
    );

    list.push(
      onSnapshot(
        query(collection(db, 'workers', uid, 'salarySlips'), orderBy('monthKey', 'desc'), limit(12)),
        (snap) => {
          slipByWorker.set(
            uid,
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SalarySlip, 'id'>) }))
          );
          emitSlips();
        },
        (e) => console.error(`Worker ${uid} slips listener error:`, e)
      )
    );

    workerUnsubs.set(uid, list);
  };

  const detachWorkerListeners = (uid: string) => {
    const list = workerUnsubs.get(uid);
    if (list) {
      list.forEach((u) => u());
      workerUnsubs.delete(uid);
    }
    attByWorker.delete(uid);
    reqByWorker.delete(uid);
    cmpByWorker.delete(uid);
    slipByWorker.delete(uid);
  };

  const unsubWorkers = onSnapshot(
    query(collection(db, 'workers'), where('siteId', '==', siteId), limit(60)),
    (snap) => {
      const workers = snap.docs.map((d) => d.data() as WorkerProfile);
      workers.sort((a, b) => a.fullName.localeCompare(b.fullName));
      callbacks.onWorkers(workers);

      const activeIds = new Set(workers.map((w) => w.ownerId));
      for (const uid of workerUnsubs.keys()) {
        if (!activeIds.has(uid)) {
          detachWorkerListeners(uid);
        }
      }
      for (const uid of activeIds) {
        attachWorkerListeners(uid);
      }
      if (workers.length === 0) {
        emitAttendance();
        emitRequests();
        emitComplaints();
        emitSlips();
      }
    },
    (err) => {
      console.error('Site workers listener error:', err);
      callbacks.onError?.(err);
    }
  );

  const unsubRoster = onSnapshot(
    query(collection(db, 'siteRoster'), where('siteId', '==', siteId), limit(80)),
    (snap) => {
      const entries = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SiteRosterEntry, 'id'>),
      }));
      entries.sort((a, b) => getMillis(b.updatedAt) - getMillis(a.updatedAt));
      callbacks.onRoster(entries);
    },
    (err) => console.error('Site roster listener error:', err)
  );

  const unsubLeaves = onSnapshot(
    query(collection(db, 'teamLeaves'), where('siteId', '==', siteId), limit(80)),
    (snap) => {
      callbacks.onTeamLeaves(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeamLeaveSlot, 'id'>),
        }))
      );
    },
    (err) => console.error('Team leaves listener error:', err)
  );

  return () => {
    unsubWorkers();
    unsubRoster();
    unsubLeaves();
    for (const uid of Array.from(workerUnsubs.keys())) {
      detachWorkerListeners(uid);
    }
  };
}

export async function punchWorkerAttendance(input: {
  worker: WorkerProfile;
  date: string;
  status: AttendanceRecord['status'];
  punchIn: string;
  punchOut: string;
  dutyHours: number;
  otHours: number;
  supervisorName: string;
}): Promise<void> {
  const { worker, date, status } = input;
  const docId = `att_${date.replace(/-/g, '_')}`;
  const path = `workers/${worker.ownerId}/attendance/${docId}`;
  const attRef = doc(db, 'workers', worker.ownerId, 'attendance', docId);

  const safeDuty =
    status === 'present'
      ? Math.max(0, Math.min(24, Number(input.dutyHours || 9)))
      : status === 'half_day'
        ? Math.max(0, Math.min(12, Number(input.dutyHours || 4.5)))
        : 0;
  const safeOt =
    status === 'present' || status === 'half_day'
      ? Math.max(0, Math.min(16, Number(input.otHours || 0)))
      : 0;

  const normalEarning =
    status === 'present'
      ? worker.dailyWage
      : status === 'half_day'
        ? Math.round(worker.dailyWage / 2)
        : 0;
  const otEarning = Math.round(safeOt * worker.otRatePerHour);
  const grossEarning = normalEarning + otEarning;

  try {
    const existing = await getDoc(attRef);
    const batch = writeBatch(db);

    if (existing.exists()) {
      batch.update(attRef, {
        siteId: worker.siteId,
        date,
        punchIn: status === 'absent' || status === 'weekly_off' ? '' : cleanStr(input.punchIn, 20),
        punchOut: status === 'absent' || status === 'weekly_off' ? '' : cleanStr(input.punchOut, 20),
        dutyHours: safeDuty,
        otHours: safeOt,
        status,
        normalEarning,
        otEarning,
        grossEarning,
        punchedBy: cleanStr(input.supervisorName, 100),
        siteName: worker.siteName,
      });
    } else {
      batch.set(attRef, {
        ownerId: worker.ownerId,
        siteId: worker.siteId,
        date,
        punchIn: status === 'absent' || status === 'weekly_off' ? '' : cleanStr(input.punchIn, 20),
        punchOut: status === 'absent' || status === 'weekly_off' ? '' : cleanStr(input.punchOut, 20),
        dutyHours: safeDuty,
        otHours: safeOt,
        status,
        normalEarning,
        otEarning,
        grossEarning,
        punchedBy: cleanStr(input.supervisorName, 100),
        siteName: worker.siteName,
        createdAt: serverTimestamp(),
      });
    }

    const statusHi =
      status === 'present'
        ? 'उपस्थित'
        : status === 'half_day'
          ? 'आधा दिन'
          : status === 'absent'
            ? 'अनुपस्थित'
            : 'साप्ताहिक अवकाश';
    const statusEn = status.replace('_', ' ').toUpperCase();

    const notifRef = doc(db, 'workers', worker.ownerId, 'notifications', makeSafeId('notif'));
    batch.set(notifRef, {
      ownerId: worker.ownerId,
      category: 'attendance',
      titleEn: `Attendance (${date}): ${statusEn}${safeOt > 0 ? ` +${safeOt}h OT` : ''}`,
      titleHi: `हाजिरी (${date}): ${statusHi}${safeOt > 0 ? ` +${safeOt} घंटे OT` : ''}`,
      messageEn: `${cleanStr(input.supervisorName, 60)} recorded ${safeDuty}h duty & ${safeOt}h OT (₹${grossEarning}).`,
      messageHi: `${cleanStr(input.supervisorName, 60)} ने ${safeDuty} घंटे ड्यूटी व ${safeOt} घंटे OT (₹${grossEarning}) दर्ज किया।`,
      isRead: false,
      dateLabel: date,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function processWorkerRequest(input: {
  worker: WorkerProfile | undefined;
  request: WorkerRequest;
  nextStatus: RequestStatus;
  adminNote: string;
  expectedDate?: string;
  otpCode?: string;
}): Promise<void> {
  const { request, nextStatus, adminNote, expectedDate, otpCode, worker } = input;
  const path = `workers/${request.ownerId}/requests/${request.id}`;
  const reqRef = doc(db, 'workers', request.ownerId, 'requests', request.id);

  try {
    const batch = writeBatch(db);
    const resolvedOtp =
      nextStatus === 'ready' && request.requestType === 'safety_ppe'
        ? cleanStr(otpCode || request.otpCode || String(Math.floor(1000 + Math.random() * 9000)), 6)
        : request.otpCode;

    const isOtpConfirmed = nextStatus === 'confirmed' && request.requestType === 'safety_ppe';

    batch.update(reqRef, {
      status: nextStatus,
      adminNote: cleanStr(adminNote, 300),
      expectedDate: cleanStr(expectedDate || request.targetDate || '', 32),
      otpCode: resolvedOtp,
      ...(isOtpConfirmed ? { otpConfirmed: true } : {}),
      siteId: worker?.siteId || request.siteId || 'site_sector18_plant',
      updatedAt: serverTimestamp(),
    });

    // Enforce 1-of-10 team leave slot atomically when approving a normal leave
    if (
      request.requestType === 'leave' &&
      nextStatus === 'approved' &&
      !request.isEmergency &&
      worker
    ) {
      const slotId = `${worker.teamId}_${request.targetDate}`.replace(/[^a-zA-Z0-9_\-]/g, '_');
      const slotRef = doc(db, 'teamLeaves', slotId);
      const slotSnap = await getDoc(slotRef);
      const maxAllowed = Math.max(1, Math.floor(worker.teamSize / 10));
      const currCount = slotSnap.exists() ? Number((slotSnap.data() as TeamLeaveSlot).approvedCount || 0) : 0;
      if (currCount >= maxAllowed) {
        throw new Error(
          `Team leave limit reached (${currCount}/${maxAllowed}) for ${request.targetDate}.`
        );
      }
      batch.set(slotRef, {
        siteId: worker.siteId,
        teamId: worker.teamId,
        date: request.targetDate,
        approvedCount: currCount + 1,
        maxAllowed,
        teamSize: worker.teamSize,
      });

      const leaveCost = request.leaveDuration === 'half_day' ? 0.5 : 1;
      batch.update(doc(db, 'workers', worker.ownerId), {
        leaveBalance: Math.max(0, worker.leaveBalance - leaveCost),
        updatedAt: serverTimestamp(),
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const notifRef = doc(db, 'workers', request.ownerId, 'notifications', makeSafeId('notif'));
    const isOtpReady = nextStatus === 'ready' && request.requestType === 'safety_ppe';
    const titleEn = isOtpReady
      ? `${request.title} Ready (OTP ${resolvedOtp})`
      : isOtpConfirmed
        ? `${request.title} Handover Verified`
        : `${request.title} · ${nextStatus.toUpperCase()}`;
    const titleHi = isOtpReady
      ? `${request.title} तैयार है (OTP ${resolvedOtp})`
      : isOtpConfirmed
        ? `${request.title} हैंडओवर सत्यापित`
        : `${request.title} · ${
            nextStatus === 'approved'
              ? 'स्वीकृत'
              : nextStatus === 'rejected'
                ? 'अस्वीकृत'
                : nextStatus === 'resolved'
                  ? 'हल हुआ'
                  : nextStatus
          }`;
    const messageEn = isOtpReady
      ? `Collect your PPE gear and tell OTP ${resolvedOtp} to your Supervisor to confirm handover. ${adminNote}`.trim()
      : isOtpConfirmed
        ? `Supervisor verified your OTP and confirmed PPE handover. ${adminNote}`.trim()
        : adminNote || `Supervisor updated status to ${nextStatus}.`;
    const messageHi = isOtpReady
      ? `PPE सामान लेने के बाद सुपरवाइजर को OTP ${resolvedOtp} बताएं ताकि वह पुष्टि कर सके। ${adminNote}`.trim()
      : isOtpConfirmed
        ? `सुपरवाइजर ने आपका OTP सत्यापित कर PPE हैंडओवर की पुष्टि कर दी है। ${adminNote}`.trim()
        : adminNote || `सुपरवाइजर ने आपके आवेदन की स्थिति अपडेट की है।`;

    batch.set(notifRef, {
      ownerId: request.ownerId,
      category: request.requestType === 'safety_ppe' ? 'safety' : 'request',
      titleEn: cleanStr(titleEn, 120),
      titleHi: cleanStr(titleHi, 160),
      messageEn: cleanStr(messageEn, 300),
      messageHi: cleanStr(messageHi, 400),
      isRead: false,
      dateLabel: today,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resolveWorkerComplaint(input: {
  complaint: WorkerComplaint;
  siteId: string;
  nextStatus: 'in_review' | 'resolved';
  resolutionNote: string;
}): Promise<void> {
  const { complaint, siteId, nextStatus, resolutionNote } = input;
  const path = `workers/${complaint.ownerId}/complaints/${complaint.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workers', complaint.ownerId, 'complaints', complaint.id), {
      status: nextStatus,
      resolutionNote: cleanStr(resolutionNote, 300),
      siteId: cleanStr(siteId, 64),
      updatedAt: serverTimestamp(),
    });

    const today = new Date().toISOString().slice(0, 10);
    batch.set(doc(db, 'workers', complaint.ownerId, 'notifications', makeSafeId('notif')), {
      ownerId: complaint.ownerId,
      category: 'complaint',
      titleEn: `Complaint ${complaint.trackingCode}: ${nextStatus === 'resolved' ? 'Resolved' : 'In Review'}`,
      titleHi: `शिकायत ${complaint.trackingCode}: ${nextStatus === 'resolved' ? 'हल हो गई' : 'जांच में है'}`,
      messageEn: cleanStr(resolutionNote || 'Supervisor updated your complaint.', 300),
      messageHi: cleanStr(resolutionNote || 'सुपरवाइजर ने आपकी शिकायत पर कार्रवाई की है।', 400),
      isRead: false,
      dateLabel: today,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveSiteRosterWorker(input: {
  email: string;
  employeeCode: string;
  fullName: string;
  fatherName: string;
  mobile: string;
  designation: string;
  department: string;
  siteId: string;
  siteName: string;
  supervisorName: string;
  supervisorPhone: string;
  dailyWage: number;
  otRatePerHour: number;
  roomNumber: string;
  teamId: string;
  teamSize: number;
  leaveBalance: number;
  createdBy: string;
}): Promise<void> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const path = `siteRoster/${normalizedEmail}`;
  const ref = doc(db, 'siteRoster', normalizedEmail);
  try {
    const existing = await getDoc(ref);
    const payload = {
      email: normalizedEmail,
      employeeCode: cleanStr(input.employeeCode.toUpperCase(), 32),
      fullName: cleanStr(input.fullName, 100),
      fatherName: cleanStr(input.fatherName || 'Not Provided', 100),
      mobile: cleanStr(input.mobile, 20),
      designation: cleanStr(input.designation, 80),
      department: cleanStr(input.department || 'Civil & Mechanical', 80),
      siteId: cleanStr(input.siteId, 64),
      siteName: cleanStr(input.siteName, 120),
      supervisorName: cleanStr(input.supervisorName, 100),
      supervisorPhone: cleanStr(input.supervisorPhone, 20),
      dailyWage: Math.max(0, Math.min(50000, Number(input.dailyWage))),
      otRatePerHour: Math.max(0, Math.min(5000, Number(input.otRatePerHour))),
      roomNumber: cleanStr(input.roomNumber, 32),
      teamId: cleanStr(input.teamId, 64),
      teamSize: Math.max(1, Math.min(200, Number(input.teamSize || 10))),
      leaveBalance: Math.max(0, Math.min(60, Number(input.leaveBalance ?? 8))),
      createdBy: cleanStr(input.createdBy, 128),
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        claimedByUid: '',
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeSiteRosterEntry(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const path = `siteRoster/${normalized}`;
  try {
    await deleteDoc(doc(db, 'siteRoster', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateWorkerSiteDetails(
  workerId: string,
  updates: {
    designation: string;
    dailyWage: number;
    otRatePerHour: number;
    roomNumber: string;
    teamId: string;
    leaveBalance: number;
  }
): Promise<void> {
  const path = `workers/${workerId}`;
  try {
    await updateDoc(doc(db, 'workers', workerId), {
      designation: cleanStr(updates.designation, 80),
      dailyWage: Math.max(0, Math.min(50000, Number(updates.dailyWage))),
      otRatePerHour: Math.max(0, Math.min(5000, Number(updates.otRatePerHour))),
      roomNumber: cleanStr(updates.roomNumber, 32),
      teamId: cleanStr(updates.teamId, 64),
      leaveBalance: Math.max(0, Math.min(60, Number(updates.leaveBalance))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function publishSalarySlip(input: {
  worker: WorkerProfile;
  monthKey: string;
  monthLabel: string;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  totalWorkingHours: number;
  totalOtHours: number;
  baseSalary: number;
  otAmount: number;
  advanceDeduction: number;
  otherDeductions: number;
  paymentStatus: 'pending' | 'paid';
  paymentDate: string;
  paymentReference: string;
}): Promise<void> {
  const { worker, monthKey } = input;
  const slipId = `slip_${monthKey.replace(/[^a-zA-Z0-9_\-]/g, '_')}`;
  const path = `workers/${worker.ownerId}/salarySlips/${slipId}`;
  const slipRef = doc(db, 'workers', worker.ownerId, 'salarySlips', slipId);

  const grossSalary = Math.max(0, Math.round(input.baseSalary + input.otAmount));
  const netPayable = Math.max(
    0,
    Math.round(grossSalary - input.advanceDeduction - input.otherDeductions)
  );

  const cleanUtr = (input.paymentReference || '').trim();
  const hasValidUtr =
    cleanUtr.length >= 4 &&
    !['CYCLE', 'PENDING', 'PENDING-CYCLE', 'UTR-PAID'].includes(cleanUtr.toUpperCase());
  const effectiveStatus: 'pending' | 'paid' = hasValidUtr ? 'paid' : 'pending';
  const storedRef = hasValidUtr ? cleanUtr : 'PENDING-CYCLE';

  try {
    const existing = await getDoc(slipRef);
    const batch = writeBatch(db);
    const fields = {
      siteId: worker.siteId,
      monthKey,
      monthLabel: cleanStr(input.monthLabel, 40),
      presentDays: Math.max(0, Math.min(31, Number(input.presentDays))),
      halfDays: Math.max(0, Math.min(31, Number(input.halfDays))),
      absentDays: Math.max(0, Math.min(31, Number(input.absentDays))),
      totalWorkingHours: Math.max(0, Math.min(600, Number(input.totalWorkingHours))),
      totalOtHours: Math.max(0, Math.min(300, Number(input.totalOtHours))),
      baseSalary: Math.max(0, Math.min(200000, Math.round(input.baseSalary))),
      otAmount: Math.max(0, Math.min(100000, Math.round(input.otAmount))),
      grossSalary,
      advanceDeduction: Math.max(0, Math.min(200000, Math.round(input.advanceDeduction))),
      otherDeductions: Math.max(0, Math.min(100000, Math.round(input.otherDeductions))),
      netPayable,
      paymentStatus: effectiveStatus,
      paymentDate: cleanStr(input.paymentDate, 20),
      paymentReference: cleanStr(storedRef, 64),
    };

    if (existing.exists()) {
      batch.update(slipRef, fields);
    } else {
      batch.set(slipRef, {
        ownerId: worker.ownerId,
        ...fields,
        createdAt: serverTimestamp(),
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const maskedAcc = worker.bankAccountMasked || 'XXXX';
    const titleEn = hasValidUtr
      ? `Salary Credited (${input.monthLabel}): ₹${netPayable.toLocaleString('en-IN')}`
      : `Salary Slip Ready (${input.monthLabel}): ₹${netPayable.toLocaleString('en-IN')}`;
    const titleHi = hasValidUtr
      ? `सैलरी क्रेडिट (${input.monthLabel}): ₹${netPayable.toLocaleString('en-IN')}`
      : `सैलरी स्लिप तैयार (${input.monthLabel}): ₹${netPayable.toLocaleString('en-IN')}`;
    const messageEn = hasValidUtr
      ? `Your salary ₹${netPayable.toLocaleString('en-IN')} has been credited to account ${maskedAcc} (UTR: ${cleanUtr}).`
      : `Your salary slip for ${input.monthLabel} is ready. Payment status: Pending UTR update.`;
    const messageHi = hasValidUtr
      ? `आपकी सैलरी ₹${netPayable.toLocaleString('en-IN')} आपके खाते ${maskedAcc} में क्रेडिट हो गई है (UTR: ${cleanUtr})।`
      : `${input.monthLabel} की सैलरी स्लिप तैयार है। भुगतान स्थिति: UTR अपडेट लंबित।`;

    batch.set(doc(db, 'workers', worker.ownerId, 'notifications', makeSafeId('notif')), {
      ownerId: worker.ownerId,
      category: 'salary',
      titleEn: cleanStr(titleEn, 120),
      titleHi: cleanStr(titleHi, 160),
      messageEn: cleanStr(messageEn, 300),
      messageHi: cleanStr(messageHi, 400),
      isRead: false,
      dateLabel: today,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAdminOverview(callbacks: {
  onSupervisors: (items: SupervisorAssignment[]) => void;
  onConfidential: (items: ConfidentialComplaint[]) => void;
  onError?: (err: unknown) => void;
}): Unsubscribe {
  const u1 = onSnapshot(
    query(collection(db, 'supervisors'), limit(50)),
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SupervisorAssignment, 'id'>),
      }));
      list.sort((a, b) => a.fullName.localeCompare(b.fullName));
      callbacks.onSupervisors(list);
    },
    (err) => callbacks.onError?.(err)
  );

  const u2 = onSnapshot(
    query(collection(db, 'confidentialComplaints'), orderBy('createdAt', 'desc'), limit(50)),
    (snap) => {
      callbacks.onConfidential(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConfidentialComplaint, 'id'>),
        }))
      );
    },
    (err) => console.error('Admin confidential listener error:', err)
  );

  return () => {
    u1();
    u2();
  };
}

export async function saveSupervisorAssignment(input: {
  email: string;
  fullName: string;
  phone: string;
  assignedSiteId: string;
  assignedSiteName: string;
  status: 'active' | 'revoked';
  assignedBy: string;
}): Promise<void> {
  const normalized = input.email.trim().toLowerCase();
  const path = `supervisors/${normalized}`;
  const ref = doc(db, 'supervisors', normalized);
  try {
    const snap = await getDoc(ref);
    const payload = {
      email: normalized,
      fullName: cleanStr(input.fullName, 100),
      phone: cleanStr(input.phone, 20),
      assignedSiteId: cleanStr(input.assignedSiteId, 64),
      assignedSiteName: cleanStr(input.assignedSiteName, 120),
      status: input.status,
      assignedBy: cleanStr(input.assignedBy, 128),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateConfidentialStatus(
  complaintId: string,
  status: ConfidentialComplaint['status'],
  officerNote: string
): Promise<void> {
  const path = `confidentialComplaints/${complaintId}`;
  try {
    await updateDoc(doc(db, 'confidentialComplaints', complaintId), {
      status,
      officerNote: cleanStr(officerNote, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
