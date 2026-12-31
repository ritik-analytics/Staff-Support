import {
  collection,
  doc,
  getDoc,
  getDocs,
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
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType, WORKER_AVATAR_URL } from './firebase';
import type {
  AttendanceRecord,
  ConfidentialComplaint,
  Lang,
  RequestType,
  SalarySlip,
  SiteRosterEntry,
  TeamLeaveSlot,
  WorkerComplaint,
  WorkerNotification,
  WorkerProfile,
  WorkerRequest,
} from '../types';

const cleanStr = (val: string, maxLen: number) => val.trim().slice(0, maxLen);

const makeSafeId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

function makeEmployeeCode(uid: string): string {
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || '0041';
  return `SVR-2026-${suffix}`;
}

import { parseOnboardingMeta, stripOnboardingTag } from './onboardingApproval';

export class OnboardingGateError extends Error {
  status: 'pending' | 'rejected';
  reason: string;
  entry: SiteRosterEntry;

  constructor(status: 'pending' | 'rejected', reason: string, entry: SiteRosterEntry) {
    super(status === 'pending' ? 'PENDING_ADMIN_APPROVAL' : 'ONBOARDING_REJECTED');
    this.status = status;
    this.reason = reason;
    this.entry = entry;
  }
}

export async function ensureWorkerProfile(user: User): Promise<WorkerProfile> {
  const path = `workers/${user.uid}`;
  const ref = doc(db, 'workers', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as WorkerProfile;
    }

    // Check if Supervisor or Admin pre-registered this worker's email in siteRoster
    let roster: SiteRosterEntry | null = null;
    const normalizedEmail = (user.email || '').trim().toLowerCase();
    if (normalizedEmail) {
      try {
        const rosterSnap = await getDoc(doc(db, 'siteRoster', normalizedEmail));
        if (rosterSnap.exists()) {
          roster = rosterSnap.data() as SiteRosterEntry;
        }
      } catch {
        // Ignore if no pre-registration exists
      }
    }

    // Gate new worker activation if Supervisor submitted profile and Admin hasn't approved yet
    if (roster) {
      const meta = parseOnboardingMeta(roster.department);
      if (meta.status === 'pending') {
        throw new OnboardingGateError('pending', '', roster);
      }
      if (meta.status === 'rejected') {
        throw new OnboardingGateError('rejected', meta.reason, roster);
      }
    }

    const rawName = (
      roster?.fullName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'SVR Worker'
    ).trim();

    const newProfile: WorkerProfile = {
      ownerId: user.uid,
      employeeCode: roster?.employeeCode || makeEmployeeCode(user.uid),
      fullName: cleanStr(rawName.length >= 2 ? rawName : 'SVR Worker', 100),
      fatherName: roster?.fatherName || 'Mahesh Kumar',
      dob: '1994-06-14',
      mobile: roster?.mobile || '+91 98765 43210',
      address: 'Block C, Worker Camp Sector 18, Gurugram',
      designation: roster?.designation || 'Senior Pipe Fitter',
      department: roster?.department
        ? stripOnboardingTag(roster.department)
        : 'Civil & Mechanical Fabrication',
      siteId: roster?.siteId || 'site_sector18_plant',
      siteName: roster?.siteName || 'SVR Sector 18 Industrial Plant',
      supervisorName: roster?.supervisorName || 'Vikram Singh',
      supervisorPhone: roster?.supervisorPhone || '+91 98111 22334',
      joiningDate: new Date().toISOString().slice(0, 10),
      dailyWage: roster?.dailyWage ?? 600,
      otRatePerHour: roster?.otRatePerHour ?? 100,
      roomNumber: roster?.roomNumber || 'Camp B · Room 204',
      teamId: roster?.teamId || 'team_fab_alpha',
      teamSize: roster?.teamSize ?? 10,
      leaveBalance: roster?.leaveBalance ?? 8,
      bankAccountMasked: 'XXXX XXXX 4821',
      bankName: 'State Bank of India',
      bankStatus: 'verified',
      emergencyContactName: 'Sunita Devi (Wife)',
      emergencyContactPhone: '+91 98222 55667',
      bloodGroup: 'B+',
      photoUrl: WORKER_AVATAR_URL,
      preferredLang: 'hi',
      sampleSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);

    if (roster && normalizedEmail && !roster.claimedByUid) {
      try {
        await updateDoc(doc(db, 'siteRoster', normalizedEmail), {
          claimedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal if roster claim fails
      }
    }

    const created = await getDoc(ref);
    return created.data() as WorkerProfile;
  } catch (error) {
    if (error instanceof OnboardingGateError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePreferredLang(uid: string, lang: Lang): Promise<void> {
  const path = `workers/${uid}`;
  try {
    await updateDoc(doc(db, 'workers', uid), {
      preferredLang: lang,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface WorkspaceData {
  attendance: AttendanceRecord[];
  salarySlips: SalarySlip[];
  requests: WorkerRequest[];
  complaints: WorkerComplaint[];
  confidentialComplaints: ConfidentialComplaint[];
  notifications: WorkerNotification[];
}

export interface WorkerLiveCallbacks {
  onProfile: (profile: WorkerProfile) => void;
  onAttendance: (items: AttendanceRecord[]) => void;
  onSalarySlips: (items: SalarySlip[]) => void;
  onRequests: (items: WorkerRequest[]) => void;
  onComplaints: (items: WorkerComplaint[]) => void;
  onConfidentialComplaints: (items: ConfidentialComplaint[]) => void;
  onNotifications: (items: WorkerNotification[]) => void;
  onTeamLeaves: (items: TeamLeaveSlot[]) => void;
  onError?: (err: unknown) => void;
}

export function subscribeWorkerWorkspace(
  uid: string,
  teamId: string,
  callbacks: WorkerLiveCallbacks
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'workers', uid),
      (snap) => {
        if (snap.exists()) {
          callbacks.onProfile(snap.data() as WorkerProfile);
        }
      },
      (err) => {
        console.error('Profile listener error:', err);
        callbacks.onError?.(err);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'workers', uid, 'attendance'), orderBy('date', 'desc'), limit(31)),
      (snap) => {
        callbacks.onAttendance(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AttendanceRecord, 'id'>),
          }))
        );
      },
      (err) => {
        console.error('Attendance listener error:', err);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'workers', uid, 'salarySlips'), orderBy('monthKey', 'desc'), limit(12)),
      (snap) => {
        callbacks.onSalarySlips(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SalarySlip, 'id'>),
          }))
        );
      },
      (err) => {
        console.error('Salary listener error:', err);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'workers', uid, 'requests'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        callbacks.onRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WorkerRequest, 'id'>),
          }))
        );
      },
      (err) => {
        console.error('Requests listener error:', err);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'workers', uid, 'complaints'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => {
        callbacks.onComplaints(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WorkerComplaint, 'id'>),
          }))
        );
      },
      (err) => {
        console.error('Complaints listener error:', err);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'workers', uid, 'notifications'), orderBy('createdAt', 'desc'), limit(30)),
      (snap) => {
        callbacks.onNotifications(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WorkerNotification, 'id'>),
          }))
        );
      },
      (err) => {
        console.error('Notifications listener error:', err);
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'confidentialComplaints'), where('ownerId', '==', uid), limit(30)),
      (snap) => {
        callbacks.onConfidentialComplaints(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ConfidentialComplaint, 'id'>),
          }))
        );
      },
      (err) => {
        console.error('Confidential listener error:', err);
      }
    )
  );

  if (teamId) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'teamLeaves'), where('teamId', '==', teamId), limit(30)),
        (snap) => {
          callbacks.onTeamLeaves(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TeamLeaveSlot, 'id'>),
            }))
          );
        },
        () => {
          callbacks.onTeamLeaves([]);
        }
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function loadWorkspaceData(uid: string): Promise<WorkspaceData> {
  const [attRes, salRes, reqRes, compRes, confRes, notifRes] = await Promise.all([
    getDocs(
      query(collection(db, 'workers', uid, 'attendance'), orderBy('date', 'desc'), limit(31))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/attendance`)),
    getDocs(
      query(collection(db, 'workers', uid, 'salarySlips'), orderBy('monthKey', 'desc'), limit(12))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/salarySlips`)),
    getDocs(
      query(collection(db, 'workers', uid, 'requests'), orderBy('createdAt', 'desc'), limit(50))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/requests`)),
    getDocs(
      query(collection(db, 'workers', uid, 'complaints'), orderBy('createdAt', 'desc'), limit(30))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/complaints`)),
    loadConfidentialForOwner(uid).catch(() => [] as ConfidentialComplaint[]),
    getDocs(
      query(collection(db, 'workers', uid, 'notifications'), orderBy('createdAt', 'desc'), limit(30))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/notifications`)),
  ]);

  return {
    attendance: attRes.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AttendanceRecord, 'id'>),
    })),
    salarySlips: salRes.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SalarySlip, 'id'>),
    })),
    requests: reqRes.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WorkerRequest, 'id'>),
    })),
    complaints: compRes.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WorkerComplaint, 'id'>),
    })),
    confidentialComplaints: confRes,
    notifications: notifRes.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WorkerNotification, 'id'>),
    })),
  };
}

export async function loadConfidentialForOwner(uid: string): Promise<ConfidentialComplaint[]> {
  const path = 'confidentialComplaints';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ConfidentialComplaint, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedStarterSiteData(profile: WorkerProfile): Promise<void> {
  if (profile.sampleSeeded) return;
  const uid = profile.ownerId;
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const d0 = new Date(now);
  const d1 = new Date(now);
  d1.setDate(now.getDate() - 1);
  const d2 = new Date(now);
  d2.setDate(now.getDate() - 2);
  const d3 = new Date(now);
  d3.setDate(now.getDate() - 3);

  const seedAttendance: Array<{ id: string; data: Omit<AttendanceRecord, 'id'> }> = [
    {
      id: `seed_att_${fmt(d0)}`,
      data: {
        ownerId: uid,
        siteId: profile.siteId,
        date: fmt(d0),
        punchIn: '08:00 AM',
        punchOut: '07:00 PM',
        dutyHours: 9,
        otHours: 2,
        status: 'present',
        normalEarning: profile.dailyWage,
        otEarning: profile.otRatePerHour * 2,
        grossEarning: profile.dailyWage + profile.otRatePerHour * 2,
        punchedBy: profile.supervisorName,
        siteName: profile.siteName,
        createdAt: serverTimestamp(),
      },
    },
    {
      id: `seed_att_${fmt(d1)}`,
      data: {
        ownerId: uid,
        siteId: profile.siteId,
        date: fmt(d1),
        punchIn: '08:05 AM',
        punchOut: '06:00 PM',
        dutyHours: 9,
        otHours: 1,
        status: 'present',
        normalEarning: profile.dailyWage,
        otEarning: profile.otRatePerHour,
        grossEarning: profile.dailyWage + profile.otRatePerHour,
        punchedBy: profile.supervisorName,
        siteName: profile.siteName,
        createdAt: serverTimestamp(),
      },
    },
    {
      id: `seed_att_${fmt(d2)}`,
      data: {
        ownerId: uid,
        siteId: profile.siteId,
        date: fmt(d2),
        punchIn: '08:00 AM',
        punchOut: '01:00 PM',
        dutyHours: 4.5,
        otHours: 0,
        status: 'half_day',
        normalEarning: Math.round(profile.dailyWage / 2),
        otEarning: 0,
        grossEarning: Math.round(profile.dailyWage / 2),
        punchedBy: profile.supervisorName,
        siteName: profile.siteName,
        createdAt: serverTimestamp(),
      },
    },
    {
      id: `seed_att_${fmt(d3)}`,
      data: {
        ownerId: uid,
        siteId: profile.siteId,
        date: fmt(d3),
        punchIn: '',
        punchOut: '',
        dutyHours: 0,
        otHours: 0,
        status: 'weekly_off',
        normalEarning: 0,
        otEarning: 0,
        grossEarning: 0,
        punchedBy: profile.supervisorName,
        siteName: profile.siteName,
        createdAt: serverTimestamp(),
      },
    },
  ];

  const path = `workers/${uid}/seed`;
  try {
    const writes: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [
      ...seedAttendance.map(({ id, data }) => ({
        ref: doc(db, 'workers', uid, 'attendance', id),
        data: data as unknown as Record<string, unknown>,
      })),
      {
        ref: doc(db, 'workers', uid, 'salarySlips', 'seed_slip_2026_12'),
        data: {
          ownerId: uid,
          siteId: profile.siteId,
          monthKey: '2026-12',
          monthLabel: 'December 2026',
          presentDays: 22,
          halfDays: 1,
          absentDays: 0,
          totalWorkingHours: 202.5,
          totalOtHours: 24,
          baseSalary: 13500,
          otAmount: 2400,
          grossSalary: 15900,
          advanceDeduction: 2000,
          otherDeductions: 0,
          netPayable: 13900,
          paymentStatus: 'pending',
          paymentDate: '2027-01-05',
          paymentReference: 'PENDING-CYCLE',
          createdAt: serverTimestamp(),
        },
      },
      {
        ref: doc(db, 'workers', uid, 'salarySlips', 'seed_slip_2026_11'),
        data: {
          ownerId: uid,
          siteId: profile.siteId,
          monthKey: '2026-11',
          monthLabel: 'November 2026',
          presentDays: 25,
          halfDays: 0,
          absentDays: 1,
          totalWorkingHours: 225,
          totalOtHours: 32,
          baseSalary: 15000,
          otAmount: 3200,
          grossSalary: 18200,
          advanceDeduction: 3000,
          otherDeductions: 200,
          netPayable: 15000,
          paymentStatus: 'paid',
          paymentDate: '2026-12-05',
          paymentReference: 'UTR6339812045',
          createdAt: serverTimestamp(),
        },
      },
      {
        ref: doc(db, 'workers', uid, 'requests', 'seed_req_safety_01'),
        data: {
          ownerId: uid,
          siteId: profile.siteId,
          workerName: profile.fullName,
          teamId: profile.teamId,
          requestType: 'safety_ppe',
          title: 'Safety Helmet & Gloves',
          category: 'safety_helmet',
          reason: 'Old helmet chin-strap damaged during beam alignment.',
          amount: 0,
          quantity: 1,
          targetDate: fmt(d0),
          leaveDuration: 'none',
          isEmergency: false,
          slaHours: 24,
          otpCode: '4829',
          otpConfirmed: false,
          attachmentName: '',
          status: 'ready',
          adminNote: 'Ready at Site Store Counter 2. Share OTP 4829 when collecting.',
          expectedDate: fmt(d0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      },
      {
        ref: doc(db, 'workers', uid, 'requests', 'seed_req_adv_01'),
        data: {
          ownerId: uid,
          siteId: profile.siteId,
          workerName: profile.fullName,
          teamId: profile.teamId,
          requestType: 'advance',
          title: 'Salary Advance',
          category: 'family_expense',
          reason: 'Monthly household rent and school fees.',
          amount: 5000,
          quantity: 1,
          targetDate: fmt(d2),
          leaveDuration: 'none',
          isEmergency: false,
          slaHours: 48,
          otpCode: '',
          otpConfirmed: false,
          attachmentName: '',
          status: 'approved',
          adminNote: 'Approved by Site HR. Adjusted in monthly slip.',
          expectedDate: fmt(d1),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      },
      {
        ref: doc(db, 'workers', uid, 'notifications', 'seed_notif_01'),
        data: {
          ownerId: uid,
          category: 'safety',
          titleEn: 'Safety Helmet Ready (OTP 4829)',
          titleHi: 'सेफ्टी हेलमेट तैयार है (OTP 4829)',
          messageEn: 'Collect from Site Store Counter 2 and confirm using OTP 4829.',
          messageHi: 'साइट स्टोर काउंटर 2 से लें और ऐप में OTP 4829 से पुष्टि करें।',
          isRead: false,
          dateLabel: fmt(d0),
          createdAt: serverTimestamp(),
        },
      },
      {
        ref: doc(db, 'workers', uid, 'notifications', 'seed_notif_02'),
        data: {
          ownerId: uid,
          category: 'salary',
          titleEn: 'OT Added: 2 Hours Today',
          titleHi: 'आज का ओवरटाइम जुड़ा: 2 घंटे',
          messageEn: 'Your supervisor recorded 2 hrs OT (₹200) for Sector 18 shift.',
          messageHi: 'सुपरवाइजर ने आपकी आज की शिफ्ट में 2 घंटे OT (₹200) दर्ज किया।',
          isRead: false,
          dateLabel: fmt(d0),
          createdAt: serverTimestamp(),
        },
      },
    ];

    const checks = await Promise.all(writes.map((w) => getDoc(w.ref).catch(() => null)));
    const safeBatch = writeBatch(db);
    let pendingCount = 0;
    writes.forEach((w, idx) => {
      if (!checks[idx] || !checks[idx]!.exists()) {
        safeBatch.set(w.ref, w.data);
        pendingCount += 1;
      }
    });

    if (pendingCount > 0) {
      await safeBatch.commit();
    }
    await updateDoc(doc(db, 'workers', uid), {
      sampleSeeded: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CreateRequestInput {
  ownerId: string;
  siteId: string;
  workerName: string;
  teamId: string;
  requestType: RequestType;
  title: string;
  category: string;
  reason: string;
  amount?: number;
  quantity?: number;
  targetDate?: string;
  leaveDuration?: 'none' | 'full_day' | 'half_day';
  isEmergency?: boolean;
  slaHours?: number;
  otpCode?: string;
  attachmentName?: string;
}

export async function createWorkerRequest(input: CreateRequestInput): Promise<string> {
  const id = makeSafeId('req');
  const path = `workers/${input.ownerId}/requests/${id}`;
  try {
    await setDoc(doc(db, 'workers', input.ownerId, 'requests', id), {
      ownerId: input.ownerId,
      siteId: cleanStr(input.siteId, 64),
      workerName: cleanStr(input.workerName, 100),
      teamId: cleanStr(input.teamId, 64),
      requestType: input.requestType,
      title: cleanStr(input.title, 120),
      category: cleanStr(input.category, 80),
      reason: cleanStr(input.reason, 600),
      amount: Math.max(0, Math.min(200000, Number(input.amount || 0))),
      quantity: Math.max(0, Math.min(100, Number(input.quantity || 1))),
      targetDate: cleanStr(input.targetDate || new Date().toISOString().slice(0, 10), 32),
      leaveDuration: input.leaveDuration || 'none',
      isEmergency: Boolean(input.isEmergency),
      slaHours: Math.max(0, Math.min(720, Number(input.slaHours ?? 24))),
      otpCode: cleanStr(input.otpCode || '', 6),
      otpConfirmed: false,
      attachmentName: cleanStr(input.attachmentName || '', 120),
      status: 'pending',
      adminNote: '',
      expectedDate: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelPendingRequest(ownerId: string, requestId: string): Promise<void> {
  const path = `workers/${ownerId}/requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'workers', ownerId, 'requests', requestId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function confirmSafetyOtp(ownerId: string, requestId: string): Promise<void> {
  const path = `workers/${ownerId}/requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'workers', ownerId, 'requests', requestId), {
      status: 'confirmed',
      otpConfirmed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function escalateWorkerRequest(
  ownerId: string,
  requestId: string,
  note: string
): Promise<void> {
  const path = `workers/${ownerId}/requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'workers', ownerId, 'requests', requestId), {
      status: 'escalated',
      adminNote: cleanStr(note, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createGeneralComplaint(input: {
  ownerId: string;
  siteId: string;
  workerName: string;
  category: string;
  description: string;
  evidenceType: 'none' | 'photo' | 'video' | 'audio';
  evidenceName: string;
  slaHours: number;
}): Promise<string> {
  const id = makeSafeId('cmp');
  const code = `CMP-${Math.random().toString(36).toUpperCase().slice(2, 7)}`;
  const path = `workers/${input.ownerId}/complaints/${id}`;
  try {
    await setDoc(doc(db, 'workers', input.ownerId, 'complaints', id), {
      ownerId: input.ownerId,
      siteId: cleanStr(input.siteId, 64),
      workerName: cleanStr(input.workerName, 100),
      trackingCode: code,
      category: cleanStr(input.category, 64),
      description: cleanStr(input.description, 1000),
      evidenceType: input.evidenceType,
      evidenceName: cleanStr(input.evidenceName, 120),
      slaHours: input.slaHours,
      status: 'open',
      resolutionNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createConfidentialComplaint(input: {
  ownerId: string;
  category: ConfidentialComplaint['category'];
  description: string;
  evidenceType: 'none' | 'photo' | 'video' | 'audio';
  evidenceName: string;
  retaliationProtectionRequested: boolean;
}): Promise<string> {
  const id = makeSafeId('conf');
  const code = `CONF-${Math.random().toString(36).toUpperCase().slice(2, 7)}`;
  const path = `confidentialComplaints/${id}`;
  try {
    await setDoc(doc(db, 'confidentialComplaints', id), {
      ownerId: input.ownerId,
      trackingCode: code,
      category: input.category,
      description: cleanStr(input.description, 1500),
      evidenceType: input.evidenceType,
      evidenceName: cleanStr(input.evidenceName, 120),
      hideIdentityFromSupervisor: true,
      retaliationProtectionRequested: input.retaliationProtectionRequested,
      routedTo: 'authorized_company_officer',
      status: 'submitted_to_officer',
      officerNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function escalateGeneralComplaint(
  ownerId: string,
  complaintId: string
): Promise<void> {
  const path = `workers/${ownerId}/complaints/${complaintId}`;
  try {
    await updateDoc(doc(db, 'workers', ownerId, 'complaints', complaintId), {
      status: 'escalated',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markNotificationRead(ownerId: string, notifId: string): Promise<void> {
  const path = `workers/${ownerId}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'workers', ownerId, 'notifications', notifId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
