import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  getMillis,
  type AttendanceRecord,
  type ConfidentialComplaint,
  type SalarySlip,
  type SiteRosterEntry,
  type SupervisorAssignment,
  type TeamLeaveSlot,
  type WorkerComplaint,
  type WorkerProfile,
  type WorkerRequest,
} from '../types';

const cleanStr = (val: string, maxLen: number) => val.trim().slice(0, maxLen);

export interface AdminWorkspaceCallbacks {
  onWorkers: (workers: WorkerProfile[]) => void;
  onRoster: (roster: SiteRosterEntry[]) => void;
  onAttendance: (items: AttendanceRecord[]) => void;
  onRequests: (items: WorkerRequest[]) => void;
  onComplaints: (items: WorkerComplaint[]) => void;
  onSalarySlips: (items: SalarySlip[]) => void;
  onTeamLeaves: (items: TeamLeaveSlot[]) => void;
  onSupervisors: (items: SupervisorAssignment[]) => void;
  onConfidential: (items: ConfidentialComplaint[]) => void;
  onError?: (err: unknown) => void;
}

export function subscribeAllSitesWorkspace(callbacks: AdminWorkspaceCallbacks): Unsubscribe {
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
        (e) => console.error(`Admin worker ${uid} attendance listener error:`, e)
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
        (e) => console.error(`Admin worker ${uid} requests listener error:`, e)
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
        (e) => console.error(`Admin worker ${uid} complaints listener error:`, e)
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
        (e) => console.error(`Admin worker ${uid} slips listener error:`, e)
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
    query(collection(db, 'workers'), limit(200)),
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
      console.error('Admin all-sites workers listener error:', err);
      callbacks.onError?.(err);
    }
  );

  const unsubRoster = onSnapshot(
    query(collection(db, 'siteRoster'), limit(200)),
    (snap) => {
      const entries = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SiteRosterEntry, 'id'>),
      }));
      entries.sort((a, b) => getMillis(b.updatedAt) - getMillis(a.updatedAt));
      callbacks.onRoster(entries);
    },
    (err) => console.error('Admin roster listener error:', err)
  );

  const unsubLeaves = onSnapshot(
    query(collection(db, 'teamLeaves'), limit(150)),
    (snap) => {
      callbacks.onTeamLeaves(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeamLeaveSlot, 'id'>),
        }))
      );
    },
    (err) => console.error('Admin teamLeaves listener error:', err)
  );

  const unsubSupervisors = onSnapshot(
    query(collection(db, 'supervisors'), limit(100)),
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

  const unsubConfidential = onSnapshot(
    query(collection(db, 'confidentialComplaints'), orderBy('createdAt', 'desc'), limit(100)),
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
    unsubWorkers();
    unsubRoster();
    unsubLeaves();
    unsubSupervisors();
    unsubConfidential();
    for (const uid of Array.from(workerUnsubs.keys())) {
      detachWorkerListeners(uid);
    }
  };
}

export async function adminUpdateWorkerAssignment(
  workerId: string,
  updates: {
    siteId: string;
    siteName: string;
    supervisorName: string;
    supervisorPhone: string;
    designation: string;
    dailyWage: number;
    otRatePerHour: number;
    roomNumber: string;
    teamId: string;
    leaveBalance: number;
    fullName?: string;
    fatherName?: string;
    dob?: string;
    mobile?: string;
    address?: string;
    department?: string;
    bankName?: string;
    bankAccountMasked?: string;
    bankStatus?: 'verified' | 'pending' | 'update_requested';
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    bloodGroup?: string;
  }
): Promise<void> {
  const path = `workers/${workerId}`;
  try {
    const payload: Record<string, unknown> = {
      siteId: cleanStr(updates.siteId, 64),
      siteName: cleanStr(updates.siteName, 120),
      supervisorName: cleanStr(updates.supervisorName, 100),
      supervisorPhone: cleanStr(updates.supervisorPhone, 20),
      designation: cleanStr(updates.designation, 80),
      dailyWage: Math.max(0, Math.min(50000, Number(updates.dailyWage))),
      otRatePerHour: Math.max(0, Math.min(5000, Number(updates.otRatePerHour))),
      roomNumber: cleanStr(updates.roomNumber, 32),
      teamId: cleanStr(updates.teamId, 64),
      leaveBalance: Math.max(0, Math.min(60, Number(updates.leaveBalance))),
      updatedAt: serverTimestamp(),
    };
    if (updates.fullName !== undefined && updates.fullName.trim().length >= 2) {
      payload.fullName = cleanStr(updates.fullName, 100);
    }
    if (updates.fatherName !== undefined && updates.fatherName.trim().length >= 2) {
      payload.fatherName = cleanStr(updates.fatherName, 100);
    }
    if (updates.dob !== undefined) payload.dob = cleanStr(updates.dob, 20);
    if (updates.mobile !== undefined) payload.mobile = cleanStr(updates.mobile, 20);
    if (updates.address !== undefined) payload.address = cleanStr(updates.address, 300);
    if (updates.department !== undefined && updates.department.trim()) {
      payload.department = cleanStr(updates.department, 80);
    }
    if (updates.bankName !== undefined) payload.bankName = cleanStr(updates.bankName, 80);
    if (updates.bankAccountMasked !== undefined) {
      payload.bankAccountMasked = cleanStr(updates.bankAccountMasked, 40);
    }
    if (updates.bankStatus !== undefined) payload.bankStatus = updates.bankStatus;
    if (updates.emergencyContactName !== undefined) {
      payload.emergencyContactName = cleanStr(updates.emergencyContactName, 100);
    }
    if (updates.emergencyContactPhone !== undefined) {
      payload.emergencyContactPhone = cleanStr(updates.emergencyContactPhone, 20);
    }
    if (updates.bloodGroup !== undefined) payload.bloodGroup = cleanStr(updates.bloodGroup, 10);

    await updateDoc(doc(db, 'workers', workerId), payload);

    // Push live confirmation notification to worker app
    try {
      const { addDoc } = await import('firebase/firestore');
      await addDoc(collection(db, 'workers', workerId, 'notifications'), {
        ownerId: workerId,
        category: 'general',
        titleEn: 'Profile Updated by Admin',
        titleHi: 'एडमिन द्वारा आपकी प्रोफ़ाइल अपडेट की गई',
        messageEn: 'Your personal, site, wage, or bank details have been updated live in your app.',
        messageHi: 'आपका व्यक्तिगत, साइट, वेतन या बैंक विवरण ऐप में लाइव अपडेट हो गया है।',
        isRead: false,
        dateLabel: new Date().toISOString().slice(0, 10),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if notif write fails
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetWorkerActiveStatus(
  worker: WorkerProfile,
  nextActive: boolean,
  reason?: string
): Promise<void> {
  const { encodeWorkerActiveDepartment } = await import('./onboardingApproval');
  const nextDept = encodeWorkerActiveDepartment(worker.department, nextActive);
  const path = `workers/${worker.ownerId}`;
  try {
    await updateDoc(doc(db, 'workers', worker.ownerId), {
      department: cleanStr(nextDept, 80),
      updatedAt: serverTimestamp(),
    });
    try {
      const { setDoc } = await import('firebase/firestore');
      const notifId = `status_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'workers', worker.ownerId, 'notifications', notifId), {
        ownerId: worker.ownerId,
        category: 'general',
        titleEn: nextActive ? 'Account Activated' : 'Account Marked Inactive',
        titleHi: nextActive ? 'आपका खाता सक्रिय कर दिया गया' : 'आपका खाता निष्क्रिय (Inactive) किया गया',
        messageEn: nextActive
          ? 'Admin has activated your worker profile. You are active on site roster.'
          : `Admin marked your profile inactive.${reason ? ` Note: ${reason}` : ''}`,
        messageHi: nextActive
          ? 'एडमिन ने आपकी प्रोफ़ाइल सक्रिय कर दी है।'
          : `एडमिन ने आपकी प्रोफ़ाइल निष्क्रिय कर दी है।${reason ? ` कारण: ${reason}` : ''}`,
        isRead: false,
        dateLabel: new Date().toISOString().slice(0, 10),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal notification write
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendLiveBroadcastToWorkers(
  workers: WorkerProfile[],
  input: {
    siteId: string; // 'all' or specific siteId
    title: string;
    message: string;
    category: 'general' | 'safety' | 'salary' | 'attendance' | 'leave';
  }
): Promise<number> {
  const { setDoc } = await import('firebase/firestore');
  const today = new Date().toISOString().slice(0, 10);
  const targets =
    input.siteId && input.siteId !== 'all'
      ? workers.filter((w) => w.siteId === input.siteId)
      : workers;
  let sent = 0;
  for (const w of targets) {
    try {
      const notifId = `bcast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'workers', w.ownerId, 'notifications', notifId), {
        ownerId: w.ownerId,
        category: input.category,
        titleEn: cleanStr(input.title, 120),
        titleHi: cleanStr(input.title, 120),
        messageEn: cleanStr(input.message, 400),
        messageHi: cleanStr(input.message, 400),
        isRead: false,
        dateLabel: today,
        createdAt: serverTimestamp(),
      });
      sent += 1;
    } catch {
      // Continue notifying remaining workers
    }
  }
  return sent;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | undefined | null>>
): void {
  const escape = (val: string | number | boolean | undefined | null) => {
    const str = val === undefined || val === null ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\r\n'
  );
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
