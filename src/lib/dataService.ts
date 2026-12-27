import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType, WORKER_AVATAR_URL } from './firebase';
import type {
  AttendanceRecord,
  ConfidentialComplaint,
  Lang,
  RequestType,
  SalarySlip,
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

export async function ensureWorkerProfile(user: User): Promise<WorkerProfile> {
  const path = `workers/${user.uid}`;
  const ref = doc(db, 'workers', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as WorkerProfile;
    }

    const rawName = (user.displayName || user.email?.split('@')[0] || 'SVR Worker').trim();
    const newProfile: WorkerProfile = {
      ownerId: user.uid,
      employeeCode: makeEmployeeCode(user.uid),
      fullName: cleanStr(rawName.length >= 2 ? rawName : 'SVR Worker', 100),
      fatherName: 'Mahesh Kumar',
      dob: '1994-06-14',
      mobile: '+91 98765 43210',
      address: 'Block C, Worker Camp Sector 18, Gurugram',
      designation: 'Senior Pipe Fitter',
      department: 'Civil & Mechanical Fabrication',
      siteId: 'site_sector18_plant',
      siteName: 'SVR Sector 18 Industrial Plant',
      supervisorName: 'Vikram Singh',
      supervisorPhone: '+91 98111 22334',
      joiningDate: '2024-03-12',
      dailyWage: 600,
      otRatePerHour: 100,
      roomNumber: 'Camp B · Room 204',
      teamId: 'team_fab_alpha',
      teamSize: 10,
      leaveBalance: 8,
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
    const created = await getDoc(ref);
    return created.data() as WorkerProfile;
  } catch (error) {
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

export async function loadWorkspaceData(uid: string): Promise<WorkspaceData> {
  const [attRes, salRes, reqRes, compRes, confRes, notifRes] = await Promise.all([
    getDocs(
      query(
        collection(db, 'workers', uid, 'attendance'),
        orderBy('date', 'desc'),
        limit(31)
      )
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/attendance`)),
    getDocs(
      query(
        collection(db, 'workers', uid, 'salarySlips'),
        orderBy('monthKey', 'desc'),
        limit(12)
      )
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/salarySlips`)),
    getDocs(
      query(
        collection(db, 'workers', uid, 'requests'),
        orderBy('createdAt', 'desc'),
        limit(50)
      )
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/requests`)),
    getDocs(
      query(
        collection(db, 'workers', uid, 'complaints'),
        orderBy('createdAt', 'desc'),
        limit(30)
      )
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, `workers/${uid}/complaints`)),
    loadConfidentialForOwner(uid).catch(() => [] as ConfidentialComplaint[]),
    getDocs(
      query(
        collection(db, 'workers', uid, 'notifications'),
        orderBy('createdAt', 'desc'),
        limit(30)
      )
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
    const { where } = await import('firebase/firestore');
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ConfidentialComplaint, 'id'>),
    }));
  } catch {
    // Fallback without orderBy in case composite index is still building
    try {
      const { where } = await import('firebase/firestore');
      const snap = await getDocs(
        query(collection(db, path), where('ownerId', '==', uid), limit(30))
      );
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ConfidentialComplaint, 'id'>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function seedStarterSiteData(profile: WorkerProfile): Promise<void> {
  if (profile.sampleSeeded) return;
  const uid = profile.ownerId;
  const batch = writeBatch(db);
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const d0 = new Date(now);
  const d1 = new Date(now);
  d1.setDate(now.getDate() - 1);
  const d2 = new Date(now);
  d2.setDate(now.getDate() - 2);
  const d3 = new Date(now);
  d3.setDate(now.getDate() - 3);

  // 4 starter attendance records (<= 10 docs total batch!)
  const seedAttendance: Array<{ id: string; data: Omit<AttendanceRecord, 'id'> }> = [
    {
      id: `seed_att_${fmt(d0)}`,
      data: {
        ownerId: uid,
        date: fmt(d0),
        punchIn: '08:00 AM',
        punchOut: '07:00 PM',
        dutyHours: 9,
        otHours: 2,
        status: 'present',
        normalEarning: 600,
        otEarning: 200,
        grossEarning: 800,
        punchedBy: profile.supervisorName,
        siteName: profile.siteName,
        createdAt: serverTimestamp(),
      },
    },
    {
      id: `seed_att_${fmt(d1)}`,
      data: {
        ownerId: uid,
        date: fmt(d1),
        punchIn: '08:05 AM',
        punchOut: '06:00 PM',
        dutyHours: 9,
        otHours: 1,
        status: 'present',
        normalEarning: 600,
        otEarning: 100,
        grossEarning: 700,
        punchedBy: profile.supervisorName,
        siteName: profile.siteName,
        createdAt: serverTimestamp(),
      },
    },
    {
      id: `seed_att_${fmt(d2)}`,
      data: {
        ownerId: uid,
        date: fmt(d2),
        punchIn: '08:00 AM',
        punchOut: '01:00 PM',
        dutyHours: 4.5,
        otHours: 0,
        status: 'half_day',
        normalEarning: 300,
        otEarning: 0,
        grossEarning: 300,
        punchedBy: profile.supervisorName,
        siteName: profile.siteName,
        createdAt: serverTimestamp(),
      },
    },
    {
      id: `seed_att_${fmt(d3)}`,
      data: {
        ownerId: uid,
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

  seedAttendance.forEach(({ id, data }) => {
    batch.set(doc(db, 'workers', uid, 'attendance', id), data);
  });

  // 2 salary slips
  batch.set(doc(db, 'workers', uid, 'salarySlips', 'seed_slip_2026_12'), {
    ownerId: uid,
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
  });

  batch.set(doc(db, 'workers', uid, 'salarySlips', 'seed_slip_2026_11'), {
    ownerId: uid,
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
  });

  // 1 Ready Safety PPE Request (to demonstrate OTP receipt confirmation!)
  batch.set(doc(db, 'workers', uid, 'requests', 'seed_req_safety_01'), {
    ownerId: uid,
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
  });

  // 1 Approved Advance History item
  batch.set(doc(db, 'workers', uid, 'requests', 'seed_req_adv_01'), {
    ownerId: uid,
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
  });

  // 2 Notifications
  batch.set(doc(db, 'workers', uid, 'notifications', 'seed_notif_01'), {
    ownerId: uid,
    category: 'safety',
    titleEn: 'Safety Helmet Ready (OTP 4829)',
    titleHi: 'सेफ्टी हेलमेट तैयार है (OTP 4829)',
    messageEn: 'Collect from Site Store Counter 2 and confirm using OTP 4829.',
    messageHi: 'साइट स्टोर काउंटर 2 से लें और ऐप में OTP 4829 से पुष्टि करें।',
    isRead: false,
    dateLabel: fmt(d0),
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'workers', uid, 'notifications', 'seed_notif_02'), {
    ownerId: uid,
    category: 'salary',
    titleEn: 'OT Added: 2 Hours Today',
    titleHi: 'आज का ओवरटाइम जुड़ा: 2 घंटे',
    messageEn: 'Your supervisor recorded 2 hrs OT (₹200) for Sector 18 shift.',
    messageHi: 'सुपरवाइजर ने आपकी आज की शिफ्ट में 2 घंटे OT (₹200) दर्ज किया।',
    isRead: false,
    dateLabel: fmt(d0),
    createdAt: serverTimestamp(),
  });

  // Commit child records FIRST while sampleSeeded is still false on worker profile
  const path = `workers/${uid}/seed`;
  try {
    await batch.commit();
    // Flip sampleSeeded flag to true so starter seed can never be re-run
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
