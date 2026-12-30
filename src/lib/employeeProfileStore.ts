import type { WorkerProfile } from '../types';

export interface FamilyMember {
  id: string;
  name: string;
  relation: 'Spouse' | 'Father' | 'Mother' | 'Son' | 'Daughter' | 'Brother' | 'Sister' | 'Other';
  ageOrDob: string;
  phone: string;
  isDependent: boolean;
  nomineeSharePct: number;
}

export interface DocumentChecklistItem {
  key: 'aadhaar' | 'pan' | 'bank_passbook' | 'pf_form11' | 'esic_card' | 'medical_fitness';
  labelEn: string;
  labelHi: string;
  status: 'verified' | 'submitted' | 'pending';
  refNumber: string;
}

export interface ExtendedEmployeeProfile {
  // Personal & Identity
  motherName: string;
  gender: 'Male' | 'Female' | 'Other';
  maritalStatus: 'Single' | 'Married' | 'Widowed' | 'Separated';
  alternatePhone: string;
  email: string;
  aadhaarNumber: string;
  panNumber: string;
  permanentAddress: string;
  homeState: string;
  pinCode: string;
  education: string;
  skillCategory: 'Skilled' | 'Semi-Skilled' | 'Unskilled' | 'Highly Skilled';
  // Statutory: PF & ESIC
  uanNumber: string;
  pfMemberId: string;
  pfStatus: 'active' | 'pending' | 'not_applicable';
  esicNumber: string;
  esicDispensary: string;
  esicStatus: 'active' | 'pending' | 'not_applicable';
  // Payroll & Bank
  accountHolderName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankBranch: string;
  payCycle: string;
  shiftTiming: string;
  weeklyOffDay: string;
  // Emergency Contact
  emergencyRelation: string;
  // Family & Nominees
  familyMembers: FamilyMember[];
  // Documents
  documents: DocumentChecklistItem[];
  updatedAt: string;
}

const STORAGE_PREFIX = 'svr_extended_profile_v1_';

export function getDefaultExtendedProfile(base: WorkerProfile, userEmail = ''): ExtendedEmployeeProfile {
  const empDigits = base.employeeCode.replace(/\D/g, '').padStart(4, '0').slice(-4);
  return {
    motherName: '—',
    gender: 'Male',
    maritalStatus: 'Married',
    alternatePhone: '',
    email: userEmail || '—',
    aadhaarNumber: 'XXXX-XXXX-4821',
    panNumber: 'ABCDE1234F',
    permanentAddress: base.address || '',
    homeState: 'Haryana',
    pinCode: '122015',
    education: 'ITI / 10th Pass',
    skillCategory: 'Skilled',
    uanNumber: `1014${empDigits}8921`,
    pfMemberId: `HR/GGN/0048219/000/${empDigits}`,
    pfStatus: 'active',
    esicNumber: `1312${empDigits}49021`,
    esicDispensary: 'ESIC Dispensary, Sector 18, Gurugram',
    esicStatus: 'active',
    accountHolderName: base.fullName,
    bankAccountNumber: base.bankAccountMasked || 'XXXX XXXX 4821',
    bankIfsc: 'SBIN0004821',
    bankBranch: 'Sector 18 Industrial Area, Gurugram',
    payCycle: 'Monthly (5th of next month)',
    shiftTiming: '08:00 AM – 05:00 PM (General Shift)',
    weeklyOffDay: 'Sunday',
    emergencyRelation: 'Spouse / Family',
    familyMembers: [
      {
        id: 'fam_1',
        name: base.emergencyContactName?.split('(')[0]?.trim() || 'Sunita Devi',
        relation: 'Spouse',
        ageOrDob: '1997-04-12',
        phone: base.emergencyContactPhone || '',
        isDependent: true,
        nomineeSharePct: 100,
      },
      {
        id: 'fam_2',
        name: base.fatherName || 'Mahesh Kumar',
        relation: 'Father',
        ageOrDob: '1965-01-01',
        phone: '',
        isDependent: true,
        nomineeSharePct: 0,
      },
    ],
    documents: [
      { key: 'aadhaar', labelEn: 'Aadhaar Card', labelHi: 'आधार कार्ड', status: 'verified', refNumber: 'XXXX-4821' },
      { key: 'pan', labelEn: 'PAN Card', labelHi: 'पैन कार्ड', status: 'pending', refNumber: 'ABCDE1234F' },
      { key: 'bank_passbook', labelEn: 'Bank Passbook / Cheque', labelHi: 'बैंक पासबुक / चेक', status: 'verified', refNumber: base.bankAccountMasked || '4821' },
      { key: 'pf_form11', labelEn: 'PF Form 11 Declaration', labelHi: 'PF फॉर्म 11 घोषणापत्र', status: 'submitted', refNumber: `UAN-${empDigits}` },
      { key: 'esic_card', labelEn: 'ESIC e-Pehchan Card', labelHi: 'ESIC ई-पहचान कार्ड', status: 'verified', refNumber: `IP-${empDigits}` },
      { key: 'medical_fitness', labelEn: 'Medical Fitness Certificate', labelHi: 'मेडिकल फिटनेस सर्टिफिकेट', status: 'pending', refNumber: '' },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function loadExtendedProfile(
  workerUid: string,
  base: WorkerProfile,
  userEmail = ''
): ExtendedEmployeeProfile {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${workerUid}`);
    if (!raw) return getDefaultExtendedProfile(base, userEmail);
    const parsed = JSON.parse(raw) as Partial<ExtendedEmployeeProfile>;
    const defaults = getDefaultExtendedProfile(base, userEmail);
    return {
      ...defaults,
      ...parsed,
      familyMembers: Array.isArray(parsed.familyMembers) ? parsed.familyMembers : defaults.familyMembers,
      documents: Array.isArray(parsed.documents) ? parsed.documents : defaults.documents,
    };
  } catch {
    return getDefaultExtendedProfile(base, userEmail);
  }
}

export function saveExtendedProfile(workerUid: string, data: ExtendedEmployeeProfile): void {
  const stamped = { ...data, updatedAt: new Date().toISOString() };
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${workerUid}`, JSON.stringify(stamped));
  } catch {
    // Ignore storage quota errors
  }
  void import('./cloudSync').then(({ trySyncExtendedProfileToCloud }) =>
    trySyncExtendedProfileToCloud(workerUid, stamped)
  );
}

export function calculateProfileCompleteness(base: WorkerProfile, ext: ExtendedEmployeeProfile): number {
  const checks = [
    Boolean(base.fullName && base.fullName.length >= 2),
    Boolean(base.mobile && base.mobile.length >= 8),
    Boolean(base.dob),
    Boolean(base.bloodGroup),
    Boolean(ext.aadhaarNumber && ext.aadhaarNumber.length >= 8),
    Boolean(ext.panNumber && ext.panNumber.length >= 5 && ext.panNumber !== 'ABCDE1234F'),
    Boolean(ext.uanNumber && ext.uanNumber.length >= 10),
    Boolean(ext.pfMemberId && ext.pfMemberId.length >= 5),
    Boolean(ext.esicNumber && ext.esicNumber.length >= 8),
    Boolean(ext.bankAccountNumber && ext.bankIfsc),
    Boolean(ext.permanentAddress && ext.permanentAddress.length >= 5),
    ext.familyMembers.length > 0,
  ];
  const filled = checks.filter(Boolean).length;
  return Math.round((filled / checks.length) * 100);
}
