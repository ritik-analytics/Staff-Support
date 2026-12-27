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
  }
): Promise<void> {
  const path = `workers/${workerId}`;
  try {
    await updateDoc(doc(db, 'workers', workerId), {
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
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
