import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  MessageCircle,
  Phone,
  Plus,
  Power,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import {
  encodeOnboardingDepartment,
  encodeWorkerActiveDepartment,
  isApprovedUnclaimed,
  isPendingOnboarding,
  isRejectedOnboarding,
  isWorkerActive,
  parseOnboardingMeta,
  stripOnboardingTag,
} from '../../lib/onboardingApproval';
import {
  loadWorkerPayrollConfig,
  saveWorkerPayrollConfig,
  type PayMode,
} from '../../lib/payrollConfigStore';
import { appendAuditLog } from '../../lib/slaEngine';
import { buildWorkerInviteMessage, openWhatsAppMessage } from '../../lib/whatsappShare';
import { BulkCsvWorkerImportModal, WorkerIdCardModal } from './AdminV3Enhancements';
import type {
  AttendanceRecord,
  Lang,
  SiteRosterEntry,
  WorkerComplaint,
  WorkerProfile,
  WorkerRequest,
} from '../../types';
import { formatINR } from '../ui/Primitives';

type CrewTab = 'workers' | 'roster' | 'approvals';
type StatusFilter = 'all' | 'active' | 'inactive';
type SortOption = 'name' | 'code' | 'wage_desc' | 'wage_asc';
type EditTab = 'personal' | 'salary' | 'bank' | 'status';

export function AdminCrewView({
  lang,
  defaultSiteId,
  defaultSiteName,
  availableSites = [],
  externalSearch = '',
  onExternalSearchChange,
  openAddTick = 0,
  workers,
  roster,
  attendance = [],
  requests = [],
  complaints = [],
  onOpenDocs,
  onAddRosterWorker,
  onRemoveRosterWorker,
  onUpdateWorkerFull,
  onToggleWorkerActive,
  onExportCrewCsv,
}: {
  lang: Lang;
  defaultSiteId: string;
  defaultSiteName: string;
  availableSites?: Array<{ id: string; name: string }>;
  externalSearch?: string;
  onExternalSearchChange?: (val: string) => void;
  openAddTick?: number;
  workers: WorkerProfile[];
  roster: SiteRosterEntry[];
  attendance?: AttendanceRecord[];
  requests?: WorkerRequest[];
  complaints?: WorkerComplaint[];
  onOpenDocs?: () => void;
  onAddRosterWorker: (input: {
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
  }) => Promise<void>;
  onRemoveRosterWorker: (email: string) => Promise<void>;
  onUpdateWorkerFull: (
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
  ) => Promise<void>;
  onToggleWorkerActive: (worker: WorkerProfile, nextActive: boolean, reason?: string) => Promise<void>;
  onExportCrewCsv: () => void;
}) {
  const [activeTab, setActiveTab] = useState<CrewTab>('workers');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('name');
  const [localSearch, setLocalSearch] = useState('');
  const search = onExternalSearchChange ? externalSearch : localSearch;
  const setSearch = onExternalSearchChange || setLocalSearch;

  const [showAdd, setShowAdd] = useState(false);
  const [editingRosterEmail, setEditingRosterEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [approvalBusyEmail, setApprovalBusyEmail] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  // Add / Edit Roster Form State
  const [email, setEmail] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [mobile, setMobile] = useState('');
  const [siteId, setSiteId] = useState(defaultSiteId || 'site_sector18_plant');
  const [siteName, setSiteName] = useState(defaultSiteName || 'SVR Sector 18 Industrial Plant');
  const [supervisorName, setSupervisorName] = useState('Vikram Singh');
  const [supervisorPhone, setSupervisorPhone] = useState('');
  const [designation, setDesignation] = useState('Pipe Fitter');
  const [department, setDepartment] = useState('Civil & Mechanical');
  const [dailyWage, setDailyWage] = useState('600');
  const [otRate, setOtRate] = useState('100');
  const [roomNumber, setRoomNumber] = useState('Camp B · Room 204');
  const [teamId, setTeamId] = useState('team_fab_alpha');
  const [leaveBalance, setLeaveBalance] = useState('8');
  const [addAsApproved, setAddAsApproved] = useState(true);

  // Edit Active/Inactive Worker Drawer State
  const [editing, setEditing] = useState<WorkerProfile | null>(null);
  const [editTab, setEditTab] = useState<EditTab>('personal');
  const [editSiteId, setEditSiteId] = useState('');
  const [editSiteName, setEditSiteName] = useState('');
  const [editSupName, setEditSupName] = useState('');
  const [editSupPhone, setEditSupPhone] = useState('');
  const [editDesig, setEditDesig] = useState('');
  const [editWage, setEditWage] = useState('');
  const [editOt, setEditOt] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editTeam, setEditTeam] = useState('');
  const [editLeave, setEditLeave] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editFatherName, setEditFatherName] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editBankName, setEditBankName] = useState('');
  const [editBankAcct, setEditBankAcct] = useState('');
  const [editBankStatus, setEditBankStatus] = useState<'verified' | 'pending' | 'update_requested'>('verified');
  const [editEmergencyName, setEditEmergencyName] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
  const [editBlood, setEditBlood] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [statusReason, setStatusReason] = useState('');

  // Persistent Payroll Settings inside Drawer
  const [editPayMode, setEditPayMode] = useState<PayMode>('daily_wage');
  const [editFixedSalary, setEditFixedSalary] = useState('0');
  const [editHra, setEditHra] = useState('0');
  const [editMobileAllow, setEditMobileAllow] = useState('0');
  const [editPerfPay, setEditPerfPay] = useState('0');
  const [editIncentive, setEditIncentive] = useState('0');
  const [editTaxRegime, setEditTaxRegime] = useState<'New Tax Regime' | 'Old Tax Regime'>('New Tax Regime');

  // KYC Viewer Modal
  const [kycWorker, setKycWorker] = useState<WorkerProfile | null>(null);
  const [kycExt, setKycExt] = useState<Record<string, unknown> | null>(null);
  const [kycTab, setKycTab] = useState<'kyc' | 'attendance' | 'advance' | 'complaints'>('kyc');
  // Enterprise v3.0: Digital ID Card & Bulk CSV Import
  const [idCardWorker, setIdCardWorker] = useState<WorkerProfile | null>(null);
  const [showCsvImport, setShowCsvImport] = useState(false);

  // Trigger Add Labour modal when clicked from Topbar / Overview
  useEffect(() => {
    if (openAddTick > 0) {
      openNewAddModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAddTick]);

  const openNewAddModal = () => {
    setEditingRosterEmail(null);
    setEmail('');
    setEmployeeCode(`SVR-${Math.floor(100 + Math.random() * 899)}`);
    setFullName('');
    setFatherName('');
    setMobile('');
    setSiteId(defaultSiteId || 'site_sector18_plant');
    setSiteName(defaultSiteName || 'SVR Sector 18 Industrial Plant');
    setSupervisorName('Vikram Singh');
    setSupervisorPhone('');
    setDesignation('Pipe Fitter');
    setDepartment('Civil & Mechanical');
    setDailyWage('600');
    setOtRate('100');
    setRoomNumber('Camp B · Room 204');
    setTeamId('team_fab_alpha');
    setLeaveBalance('8');
    setAddAsApproved(true);
    setShowAdd(true);
  };

  const openEditRosterModal = (entry: SiteRosterEntry) => {
    const meta = parseOnboardingMeta(entry.department);
    setEditingRosterEmail(entry.email);
    setEmail(entry.email);
    setEmployeeCode(entry.employeeCode);
    setFullName(entry.fullName);
    setFatherName(entry.fatherName);
    setMobile(entry.mobile);
    setSiteId(entry.siteId);
    setSiteName(entry.siteName);
    setSupervisorName(entry.supervisorName);
    setSupervisorPhone(entry.supervisorPhone || '');
    setDesignation(entry.designation);
    setDepartment(meta.cleanDepartment);
    setDailyWage(String(entry.dailyWage));
    setOtRate(String(entry.otRatePerHour));
    setRoomNumber(entry.roomNumber);
    setTeamId(entry.teamId);
    setLeaveBalance(String(entry.leaveBalance));
    setAddAsApproved(meta.status !== 'pending');
    setShowAdd(true);
  };

  const openEditDrawer = (w: WorkerProfile) => {
    const meta = parseOnboardingMeta(w.department);
    setEditing(w);
    setEditTab('personal');
    setEditSiteId(w.siteId);
    setEditSiteName(w.siteName);
    setEditSupName(w.supervisorName);
    setEditSupPhone(w.supervisorPhone);
    setEditDesig(w.designation);
    setEditWage(String(w.dailyWage));
    setEditOt(String(w.otRatePerHour));
    setEditRoom(w.roomNumber);
    setEditTeam(w.teamId);
    setEditLeave(String(w.leaveBalance));
    setEditFullName(w.fullName);
    setEditFatherName(w.fatherName);
    setEditDob(w.dob || '');
    setEditMobile(w.mobile);
    setEditAddress(w.address || '');
    setEditDepartment(meta.cleanDepartment);
    setEditBankName(w.bankName || '');
    setEditBankAcct(w.bankAccountMasked || '');
    setEditBankStatus(w.bankStatus || 'verified');
    setEditEmergencyName(w.emergencyContactName || '');
    setEditEmergencyPhone(w.emergencyContactPhone || '');
    setEditBlood(w.bloodGroup || '');
    setEditActive(meta.active);
    setStatusReason('');

    const cfg = loadWorkerPayrollConfig(w.ownerId);
    setEditPayMode(cfg.payMode);
    setEditFixedSalary(String(cfg.fixedMonthlySalary || 0));
    setEditHra(String(cfg.hraMonthly || 0));
    setEditMobileAllow(String(cfg.mobileAllowance || 0));
    setEditPerfPay(String(cfg.performancePay || 0));
    setEditIncentive(String(cfg.monthlyIncentive || 0));
    setEditTaxRegime(cfg.taxRegime);
  };

  const openKycView = async (w: WorkerProfile) => {
    setKycWorker(w);
    setKycExt(null);
    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const { db } = await import('../../lib/firebase');
      const snap = await getDoc(doc(db, 'workers', w.ownerId, 'privateProfile', 'kyc'));
      if (snap.exists()) {
        setKycExt(snap.data() as Record<string, unknown>);
        return;
      }
    } catch {
      // Fallback to local extended profile
    }
    const { loadExtendedProfile } = await import('../../lib/employeeProfileStore');
    setKycExt(loadExtendedProfile(w.ownerId, w) as unknown as Record<string, unknown>);
  };

  // Counts & Filter Options
  const pendingApprovals = useMemo(() => roster.filter((r) => isPendingOnboarding(r)), [roster]);
  const awaitingSignup = useMemo(() => roster.filter((r) => isApprovedUnclaimed(r)), [roster]);
  const rejectedRoster = useMemo(() => roster.filter((r) => isRejectedOnboarding(r)), [roster]);
  const activeWorkersCount = useMemo(() => workers.filter((w) => isWorkerActive(w)).length, [workers]);
  const inactiveWorkersCount = workers.length - activeWorkersCount;

  const departments = useMemo(() => {
    const set = new Set<string>();
    workers.forEach((w) => set.add(stripOnboardingTag(w.department)));
    return Array.from(set).sort();
  }, [workers]);

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = workers.filter((w) => {
      const active = isWorkerActive(w);
      if (statusFilter === 'active' && !active) return false;
      if (statusFilter === 'inactive' && active) return false;
      if (deptFilter !== 'all' && stripOnboardingTag(w.department) !== deptFilter) return false;
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.employeeCode.toLowerCase().includes(q) ||
        w.mobile.toLowerCase().includes(q) ||
        w.siteId.toLowerCase().includes(q) ||
        w.siteName.toLowerCase().includes(q) ||
        w.designation.toLowerCase().includes(q)
      );
    });
    const sorted = [...list];
    if (sortBy === 'code') sorted.sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
    else if (sortBy === 'wage_desc') sorted.sort((a, b) => b.dailyWage - a.dailyWage);
    else if (sortBy === 'wage_asc') sorted.sort((a, b) => a.dailyWage - b.dailyWage);
    else sorted.sort((a, b) => a.fullName.localeCompare(b.fullName));
    return sorted;
  }, [workers, search, statusFilter, deptFilter, sortBy]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = roster.filter((r) => !r.claimedByUid);
    if (!q) return list;
    return list.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.mobile.toLowerCase().includes(q) ||
        r.designation.toLowerCase().includes(q)
    );
  }, [roster, search]);

  const handleSaveRoster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !fullName.trim() || !employeeCode.trim()) return;
    setBusy(true);
    try {
      const encodedDept = encodeOnboardingDepartment(
        addAsApproved ? 'approved' : 'pending',
        department || 'Civil & Mechanical'
      );
      await onAddRosterWorker({
        email: email.trim().toLowerCase(),
        employeeCode: employeeCode.trim().toUpperCase(),
        fullName: fullName.trim(),
        fatherName: fatherName.trim() || 'Not Provided',
        mobile: mobile.trim(),
        designation: designation.trim() || 'Technician',
        department: encodedDept,
        siteId: siteId.trim() || 'site_sector18_plant',
        siteName: siteName.trim() || siteId.trim(),
        supervisorName: supervisorName.trim() || 'Site Supervisor',
        supervisorPhone: supervisorPhone.trim(),
        dailyWage: Number(dailyWage || 0),
        otRatePerHour: Number(otRate || 0),
        roomNumber: roomNumber.trim(),
        teamId: teamId.trim() || 'team_fab_alpha',
        teamSize: 10,
        leaveBalance: Number(leaveBalance || 8),
        createdBy: 'Admin Web',
      });
      setShowAdd(false);
      if (!addAsApproved) setActiveTab('approvals');
      else setActiveTab('roster');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickToggleActive = async (worker: WorkerProfile) => {
    const nextActive = !isWorkerActive(worker);
    setStatusBusyId(worker.ownerId);
    try {
      await onToggleWorkerActive(worker, nextActive);
      appendAuditLog({
        actor: 'Admin Web',
        role: 'admin',
        action: nextActive ? 'WORKER_ACTIVATED' : 'WORKER_DEACTIVATED',
        entityType: 'request',
        entityId: worker.employeeCode,
        details: `${worker.fullName} set to ${nextActive ? 'Active' : 'Inactive'}`,
      });
    } finally {
      setStatusBusyId(null);
    }
  };

  const handleSaveWorkerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const encodedDept = encodeWorkerActiveDepartment(editDepartment, editActive);
      await onUpdateWorkerFull(editing.ownerId, {
        siteId: editSiteId.trim() || editing.siteId,
        siteName: editSiteName.trim() || editing.siteName,
        supervisorName: editSupName.trim() || editing.supervisorName,
        supervisorPhone: editSupPhone.trim(),
        designation: editDesig.trim() || editing.designation,
        dailyWage: Number(editWage || 0),
        otRatePerHour: Number(editOt || 0),
        roomNumber: editRoom.trim(),
        teamId: editTeam.trim() || editing.teamId,
        leaveBalance: Number(editLeave || 0),
        fullName: editFullName.trim() || editing.fullName,
        fatherName: editFatherName.trim() || editing.fatherName,
        dob: editDob.trim(),
        mobile: editMobile.trim(),
        address: editAddress.trim(),
        department: encodedDept,
        bankName: editBankName.trim(),
        bankAccountMasked: editBankAcct.trim(),
        bankStatus: editBankStatus,
        emergencyContactName: editEmergencyName.trim(),
        emergencyContactPhone: editEmergencyPhone.trim(),
        bloodGroup: editBlood.trim(),
      });

      const prevCfg = loadWorkerPayrollConfig(editing.ownerId);
      saveWorkerPayrollConfig(editing.ownerId, {
        ...prevCfg,
        payMode: editPayMode,
        fixedMonthlySalary: Math.max(0, Number(editFixedSalary || 0)),
        hraMonthly: Math.max(0, Number(editHra || 0)),
        mobileAllowance: Math.max(0, Number(editMobileAllow || 0)),
        performancePay: Math.max(0, Number(editPerfPay || 0)),
        monthlyIncentive: Math.max(0, Number(editIncentive || 0)),
        taxRegime: editTaxRegime,
      });

      if (editActive !== isWorkerActive(editing)) {
        appendAuditLog({
          actor: 'Admin Web',
          role: 'admin',
          action: editActive ? 'WORKER_ACTIVATED' : 'WORKER_DEACTIVATED',
          entityType: 'request',
          entityId: editing.employeeCode,
          details: `${editFullName} -> ${editActive ? 'Active' : 'Inactive'}${statusReason ? ` (${statusReason})` : ''}`,
        });
      }
      setEditing(null);
    } finally {
      setBusy(false);
    }
  };

  const handleApproveRoster = async (entry: SiteRosterEntry) => {
    setApprovalBusyEmail(entry.email);
    try {
      await onAddRosterWorker({
        ...entry,
        department: encodeOnboardingDepartment('approved', entry.department),
      });
    } finally {
      setApprovalBusyEmail(null);
    }
  };

  const handleRejectRoster = async (entry: SiteRosterEntry) => {
    const reason = (rejectReasons[entry.email] || '').trim() || 'Review wage/details';
    setApprovalBusyEmail(entry.email);
    try {
      await onAddRosterWorker({
        ...entry,
        department: encodeOnboardingDepartment('rejected', entry.department, reason),
      });
      setRejectReasons((prev) => ({ ...prev, [entry.email]: '' }));
    } finally {
      setApprovalBusyEmail(null);
    }
  };

  const initials = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0] || '')
      .join('')
      .toUpperCase() || 'W';

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {lang === 'hi' ? 'लेबर और स्टाफ प्रबंधन' : 'Workforce Directory'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'नए लेबर जोड़ें, पूरी प्रोफ़ाइल व बैंक एडिट करें, और एक क्लिक में Active / Inactive करें'
              : 'Add new labour, edit profiles & bank details, toggle Active/Inactive status, and approve onboarding requests'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCsvImport(true)}
            className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'CSV इम्पोर्ट' : 'Import CSV'}</span>
          </button>
          <button
            type="button"
            onClick={onExportCrewCsv}
            className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'क्रू CSV डाउनलोड' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={openNewAddModal}
            className="h-9 px-4 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'hi' ? 'नया लेबर जोड़ें' : 'Add New Labour'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Status KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          {
            label: lang === 'hi' ? 'कुल लेबर' : 'All Workers',
            value: workers.length,
            icon: Users,
            tone: 'text-slate-900',
            active: activeTab === 'workers' && statusFilter === 'all',
            onClick: () => {
              setActiveTab('workers');
              setStatusFilter('all');
            },
          },
          {
            label: lang === 'hi' ? 'सक्रिय (Active)' : 'Active',
            value: activeWorkersCount,
            icon: UserCheck,
            tone: 'text-emerald-700',
            active: activeTab === 'workers' && statusFilter === 'active',
            onClick: () => {
              setActiveTab('workers');
              setStatusFilter('active');
            },
          },
          {
            label: lang === 'hi' ? 'निष्क्रिय (Inactive)' : 'Inactive',
            value: inactiveWorkersCount,
            icon: UserX,
            tone: 'text-red-700',
            active: activeTab === 'workers' && statusFilter === 'inactive',
            onClick: () => {
              setActiveTab('workers');
              setStatusFilter('inactive');
            },
          },
          {
            label: lang === 'hi' ? 'स्वीकृति प्रतीक्षित' : 'Pending Approval',
            value: pendingApprovals.length,
            icon: Clock,
            tone: 'text-amber-700',
            active: activeTab === 'approvals',
            onClick: () => setActiveTab('approvals'),
          },
          {
            label: lang === 'hi' ? 'रोस्टर प्रतीक्षित' : 'Awaiting Signup',
            value: awaitingSignup.length,
            icon: Building2,
            tone: 'text-sky-700',
            active: activeTab === 'roster',
            onClick: () => setActiveTab('roster'),
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
                card.active
                  ? 'bg-[#0F1B2D] text-white border-[#0F1B2D] shadow-sm'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium">
                <span className={card.active ? 'text-slate-300' : 'text-slate-500'}>
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 ${card.active ? 'text-amber-400' : 'text-slate-400'}`} />
              </div>
              <p
                className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${
                  card.active ? 'text-white' : card.tone
                }`}
              >
                {card.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Card with Tabs + Filters + Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {/* Tabs & Filter Bar */}
        <div className="px-4 sm:px-5 pt-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-1 -mb-px overflow-x-auto">
            {[
              {
                id: 'workers' as CrewTab,
                label: lang === 'hi' ? `वर्कर सूची (${workers.length})` : `Workers (${workers.length})`,
              },
              {
                id: 'roster' as CrewTab,
                label:
                  lang === 'hi'
                    ? `रोस्टर (${awaitingSignup.length + rejectedRoster.length})`
                    : `Pre-Registered (${awaitingSignup.length + rejectedRoster.length})`,
              },
              {
                id: 'approvals' as CrewTab,
                label:
                  lang === 'hi'
                    ? `स्वीकृति कतार (${pendingApprovals.length})`
                    : `Approval Queue (${pendingApprovals.length})`,
              },
            ].map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'border-[#0F1B2D] text-[#0F1B2D]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'hi' ? 'खोजें...' : 'Filter name / code / mobile...'}
                className="h-8 w-48 sm:w-56 rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs focus:outline-none focus:border-[#0F1B2D]"
              />
            </div>

            {activeTab === 'workers' ? (
              <>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                >
                  <option value="all">{lang === 'hi' ? 'सभी विभाग' : 'All Depts'}</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                >
                  <option value="name">{lang === 'hi' ? 'नाम (A–Z)' : 'Sort: Name'}</option>
                  <option value="code">{lang === 'hi' ? 'कोड' : 'Sort: Code'}</option>
                  <option value="wage_desc">{lang === 'hi' ? 'वेतन (ज्यादा)' : 'Wage: High–Low'}</option>
                  <option value="wage_asc">{lang === 'hi' ? 'वेतन (कम)' : 'Wage: Low–High'}</option>
                </select>
              </>
            ) : null}
          </div>
        </div>

        {/* Tab 1: Active & Inactive Workers Desktop Table */}
        {activeTab === 'workers' ? (
          filteredWorkers.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <Users className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-600">
                {lang === 'hi'
                  ? 'इस फ़िल्टर में कोई वर्कर नहीं मिला।'
                  : 'No workers match the current filter.'}
              </p>
              <button
                type="button"
                onClick={openNewAddModal}
                className="h-9 px-4 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                <span>{lang === 'hi' ? 'नया लेबर जोड़ें' : 'Add New Labour'}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3 px-4">{lang === 'hi' ? 'कर्मचारी' : 'Employee'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'कोड' : 'Code'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'साइट व विभाग' : 'Site & Dept'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'संपर्क' : 'Contact'}</th>
                    <th className="py-3 px-3 text-right">{lang === 'hi' ? 'वेतन / OT' : 'Wage / OT'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'बैंक' : 'Bank'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'स्थिति' : 'Status'}</th>
                    <th className="py-3 px-4 text-right">{lang === 'hi' ? 'कार्रवाई' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredWorkers.map((w) => {
                    const active = isWorkerActive(w);
                    const cleanDept = stripOnboardingTag(w.department);
                    const cfg = loadWorkerPayrollConfig(w.ownerId);
                    const isFixed = cfg.payMode === 'monthly_fixed' && cfg.fixedMonthlySalary > 0;
                    const rowBusy = statusBusyId === w.ownerId;
                    return (
                      <tr
                        key={w.ownerId}
                        className={`hover:bg-slate-50/90 transition-colors ${
                          !active ? 'bg-slate-50/50 opacity-80' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                active
                                  ? 'bg-[#0F1B2D] text-amber-400'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {initials(w.fullName)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{w.fullName}</p>
                              <p className="text-xs text-slate-500 truncate">
                                {w.designation} · S/o {w.fatherName}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                            {w.employeeCode}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                            {w.siteName}
                          </p>
                          <p className="text-[11px] text-slate-500 whitespace-nowrap">{cleanDept}</p>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-700">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {w.mobile || '—'}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-right whitespace-nowrap font-mono tabular-nums">
                          {isFixed ? (
                            <div>
                              <span className="text-xs font-bold text-slate-900">
                                {formatINR(cfg.fixedMonthlySalary)}/mo
                              </span>
                              <p className="text-[10px] text-sky-700 font-sans font-semibold">
                                Fixed + {formatINR(w.otRatePerHour)}/h OT
                              </p>
                            </div>
                          ) : (
                            <div>
                              <span className="text-xs font-bold text-slate-900">
                                {formatINR(w.dailyWage)}/d
                              </span>
                              <p className="text-[10px] text-slate-500">
                                OT {formatINR(w.otRatePerHour)}/h
                              </p>
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              w.bankStatus === 'verified'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                                : w.bankStatus === 'update_requested'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {w.bankStatus}
                          </span>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => handleQuickToggleActive(w)}
                            title={
                              active
                                ? lang === 'hi'
                                  ? 'क्लिक कर निष्क्रिय करें'
                                  : 'Click to mark Inactive'
                                : lang === 'hi'
                                  ? 'क्लिक कर सक्रिय करें'
                                  : 'Click to mark Active'
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                              active
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                active ? 'bg-emerald-500' : 'bg-red-500'
                              }`}
                            />
                            <span>
                              {rowBusy
                                ? '...'
                                : active
                                  ? lang === 'hi'
                                    ? 'सक्रिय'
                                    : 'Active'
                                  : lang === 'hi'
                                    ? 'निष्क्रिय'
                                    : 'Inactive'}
                            </span>
                          </button>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                openWhatsAppMessage(
                                  w.mobile,
                                  buildWorkerInviteMessage({
                                    fullName: w.fullName,
                                    employeeCode: w.employeeCode,
                                    email: '',
                                    siteName: w.siteName,
                                    dailyWage: w.dailyWage,
                                  })
                                )
                              }
                              className="h-8 w-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center cursor-pointer"
                              title="WhatsApp Worker"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setIdCardWorker(w)}
                              className="h-8 w-8 rounded-lg border border-slate-200 hover:bg-amber-50 hover:text-amber-800 text-slate-600 inline-flex items-center justify-center cursor-pointer"
                              title="Digital ID Card (QR)"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openKycView(w)}
                              className="h-8 w-8 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center cursor-pointer"
                              title={lang === 'hi' ? 'KYC देखें' : 'View KYC'}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditDrawer(w)}
                              className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-[#0F1B2D] hover:text-white hover:border-[#0F1B2D] text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>{lang === 'hi' ? 'एडिट' : 'Edit'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'approvals' ? (
          /* Tab 2: Supervisor-Submitted Onboarding Queue */
          pendingApprovals.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-medium text-slate-600">
                {lang === 'hi'
                  ? 'अभी कोई नया प्रोफ़ाइल स्वीकृति के लिए लंबित नहीं है।'
                  : 'All caught up — no pending supervisor onboarding requests.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingApprovals.map((entry) => {
                const isBusyRow = approvalBusyEmail === entry.email;
                const cleanDept = stripOnboardingTag(entry.department);
                return (
                  <div
                    key={entry.email}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-amber-50/30"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900">{entry.fullName}</span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-mono text-[11px] font-bold">
                          {entry.employeeCode}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          {entry.designation} · {cleanDept}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {entry.email} · {entry.mobile || 'No phone'} · Site: {entry.siteName}
                      </p>
                      <p className="text-xs font-mono text-slate-500">
                        Wage {formatINR(entry.dailyWage)}/d · OT {formatINR(entry.otRatePerHour)}/h ·
                        Submitted by {entry.createdBy}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={rejectReasons[entry.email] || ''}
                        onChange={(e) =>
                          setRejectReasons((prev) => ({ ...prev, [entry.email]: e.target.value }))
                        }
                        placeholder={lang === 'hi' ? 'अस्वीकार कारण (वैकल्पिक)' : 'Reject reason (optional)'}
                        className="h-9 w-44 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                      <button
                        type="button"
                        disabled={isBusyRow}
                        onClick={() => handleRejectRoster(entry)}
                        className="h-9 px-3 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'अस्वीकार' : 'Reject'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusyRow}
                        onClick={() => handleApproveRoster(entry)}
                        className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'स्वीकृत करें' : 'Approve & Activate'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Tab 3: Pre-Registered Roster Table */
          filteredRoster.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <UserPlus className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-600">
                {lang === 'hi'
                  ? 'कोई प्री-रजिस्टर्ड रोस्टर एंट्री नहीं है।'
                  : 'No pre-registered roster entries waiting for worker signup.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3 px-4">{lang === 'hi' ? 'लेबर विवरण' : 'Worker'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'कोड' : 'Code'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'ईमेल / मोबाइल' : 'Email / Phone'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'साइट / पद' : 'Site / Role'}</th>
                    <th className="py-3 px-3 text-right">{lang === 'hi' ? 'वेतन' : 'Wage'}</th>
                    <th className="py-3 px-3">{lang === 'hi' ? 'स्थिति' : 'Status'}</th>
                    <th className="py-3 px-4 text-right">{lang === 'hi' ? 'कार्रवाई' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRoster.map((entry) => {
                    const meta = parseOnboardingMeta(entry.department);
                    return (
                      <tr key={entry.email} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {entry.fullName}
                          <p className="text-xs font-normal text-slate-500">S/o {entry.fatherName}</p>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-700">
                          {entry.employeeCode}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          <p>{entry.email}</p>
                          <p className="font-mono text-slate-500">{entry.mobile || '—'}</p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700">
                          <p className="font-medium">{entry.siteName}</p>
                          <p className="text-slate-500">{entry.designation}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-slate-900 whitespace-nowrap">
                          {formatINR(entry.dailyWage)}/d · +{formatINR(entry.otRatePerHour)}/h
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              meta.status === 'approved'
                                ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                : meta.status === 'rejected'
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {meta.status === 'approved'
                              ? 'Awaiting Signup'
                              : meta.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                openWhatsAppMessage(
                                  entry.mobile,
                                  buildWorkerInviteMessage({
                                    fullName: entry.fullName,
                                    employeeCode: entry.employeeCode,
                                    email: entry.email,
                                    siteName: entry.siteName,
                                    dailyWage: entry.dailyWage,
                                  })
                                )
                              }
                              className="h-8 w-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center cursor-pointer"
                              title="Send WhatsApp Login Invite"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditRosterModal(entry)}
                              className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveRosterWorker(entry.email)}
                              className="h-8 w-8 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                              title="Delete Roster Entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* Centered Desktop Modal: Add / Edit Roster Labour */}
      {showAdd ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]">
          <form
            onSubmit={handleSaveRoster}
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-modal-pop max-h-[90vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingRosterEmail
                    ? lang === 'hi'
                      ? 'रोस्टर लेबर एडिट करें'
                      : 'Edit Pre-Registered Labour'
                    : lang === 'hi'
                      ? 'नया लेबर जोड़ें'
                      : 'Add New Labour'}
                </h3>
                <p className="text-xs text-slate-500">
                  {lang === 'hi'
                    ? 'सेव होते ही यह वर्कर SVR Labour ऐप में लॉगिन कर सकेगा'
                    : 'Saved live to Firestore roster — worker activates automatically upon signup'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="h-8 w-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'पूरा नाम *' : 'Full Name *'}
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'पिता का नाम' : "Father's Name"}
                </label>
                <input
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'लॉगिन ईमेल *' : 'Login Email *'}
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editingRosterEmail)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="worker@gmail.com"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'कर्मचारी कोड *' : 'Employee Code *'}
                </label>
                <input
                  required
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                  placeholder="SVR-204"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'मोबाइल नंबर' : 'Mobile Number'}
                </label>
                <input
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="+91 98XXXXXX10"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'पद (Designation)' : 'Designation'}
                </label>
                <input
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'विभाग' : 'Department'}
                </label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'साइट चुनें' : 'Site Assignment'}
                </label>
                <select
                  value={siteId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSiteId(nextId);
                    const found = availableSites.find((s) => s.id === nextId);
                    if (found) setSiteName(found.name);
                  }}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {availableSites.length > 0 ? (
                    availableSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))
                  ) : (
                    <option value={siteId}>{siteName}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'दैनिक मजदूरी (₹)' : 'Daily Wage (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={dailyWage}
                  onChange={(e) => setDailyWage(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'ओवरटाइम दर (₹/घंटा)' : 'OT Rate (₹/hr)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={otRate}
                  onChange={(e) => setOtRate(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'सुपरवाइजर नाम' : 'Supervisor Name'}
                </label>
                <input
                  value={supervisorName}
                  onChange={(e) => setSupervisorName(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'hi' ? 'कमरा / कैंप' : 'Room / Camp'}
                </label>
                <input
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2 pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addAsApproved}
                    onChange={(e) => setAddAsApproved(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    {lang === 'hi'
                      ? 'तुरंत स्वीकृत (Approved & Active) रखें ताकि वर्कर सीधे लॉगिन कर सके'
                      : 'Approve immediately so worker can sign in right away'}
                  </span>
                </label>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-9 px-5 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {busy
                  ? '...'
                  : editingRosterEmail
                    ? lang === 'hi'
                      ? 'बदलाव सेव करें'
                      : 'Save Changes'
                    : lang === 'hi'
                      ? 'लेबर जोड़ें'
                      : 'Add Labour to Roster'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Right Slide-Over Drawer: Edit Worker (Personal, Salary, Bank, Active/Inactive) */}
      {editing ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col animate-drawer-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#0F1B2D] text-amber-400 flex items-center justify-center font-bold text-sm shrink-0">
                  {initials(editing.fullName)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">{editing.fullName}</h3>
                  <p className="text-xs font-mono text-slate-500">
                    {editing.employeeCode} · {editing.siteName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-8 w-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="px-6 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-white">
              {[
                { id: 'personal' as EditTab, label: lang === 'hi' ? 'व्यक्तिगत व जॉब' : 'Personal & Job' },
                { id: 'salary' as EditTab, label: lang === 'hi' ? 'वेतन व Pay Mode' : 'Salary Structure' },
                { id: 'bank' as EditTab, label: lang === 'hi' ? 'बैंक व इमरजेंसी' : 'Bank & Emergency' },
                { id: 'status' as EditTab, label: lang === 'hi' ? 'Active / Inactive' : 'Status' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEditTab(t.id)}
                  className={`px-3 py-3 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
                    editTab === t.id
                      ? 'border-[#0F1B2D] text-[#0F1B2D]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSaveWorkerEdit} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {editTab === 'personal' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                      <input
                        value={editFullName}
                        onChange={(e) => setEditFullName(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Father's Name</label>
                      <input
                        value={editFatherName}
                        onChange={(e) => setEditFatherName(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile</label>
                      <input
                        value={editMobile}
                        onChange={(e) => setEditMobile(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">DOB</label>
                      <input
                        type="date"
                        value={editDob}
                        onChange={(e) => setEditDob(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
                      <input
                        value={editDesig}
                        onChange={(e) => setEditDesig(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                      <input
                        value={editDepartment}
                        onChange={(e) => setEditDepartment(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Site ID</label>
                      <input
                        value={editSiteId}
                        onChange={(e) => setEditSiteId(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Site Name</label>
                      <input
                        value={editSiteName}
                        onChange={(e) => setEditSiteName(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Supervisor Name</label>
                      <input
                        value={editSupName}
                        onChange={(e) => setEditSupName(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Room / Camp</label>
                      <input
                        value={editRoom}
                        onChange={(e) => setEditRoom(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Team ID</label>
                      <input
                        value={editTeam}
                        onChange={(e) => setEditTeam(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Leave Balance</label>
                      <input
                        type="number"
                        value={editLeave}
                        onChange={(e) => setEditLeave(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                      <input
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                  </div>
                ) : editTab === 'salary' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Daily Wage (₹)</label>
                        <input
                          type="number"
                          value={editWage}
                          onChange={(e) => setEditWage(e.target.value)}
                          className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">OT Rate (₹/hr)</label>
                        <input
                          type="number"
                          value={editOt}
                          onChange={(e) => setEditOt(e.target.value)}
                          className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900">
                          {lang === 'hi' ? 'पेरोल मोड (एक बार सेट करें)' : 'Pay Mode (Saved Once)'}
                        </p>
                        <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                          {(['daily_wage', 'monthly_fixed'] as PayMode[]).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setEditPayMode(m)}
                              className={`px-3 py-1.5 text-[11px] font-semibold cursor-pointer ${
                                editPayMode === m ? 'bg-[#0F1B2D] text-white' : 'text-slate-600'
                              }`}
                            >
                              {m === 'daily_wage' ? 'Daily Wage' : 'Monthly Fixed'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Fixed Monthly Salary (₹)</label>
                          <input
                            type="number"
                            value={editFixedSalary}
                            onChange={(e) => setEditFixedSalary(e.target.value)}
                            className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">HRA (₹/mo)</label>
                          <input
                            type="number"
                            value={editHra}
                            onChange={(e) => setEditHra(e.target.value)}
                            className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Mobile Allowance (₹)</label>
                          <input
                            type="number"
                            value={editMobileAllow}
                            onChange={(e) => setEditMobileAllow(e.target.value)}
                            className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Perf. Pay (₹)</label>
                          <input
                            type="number"
                            value={editPerfPay}
                            onChange={(e) => setEditPerfPay(e.target.value)}
                            className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Monthly Incentive (₹)</label>
                          <input
                            type="number"
                            value={editIncentive}
                            onChange={(e) => setEditIncentive(e.target.value)}
                            className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tax Regime</label>
                          <select
                            value={editTaxRegime}
                            onChange={(e) =>
                              setEditTaxRegime(e.target.value as 'New Tax Regime' | 'Old Tax Regime')
                            }
                            className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                          >
                            <option value="New Tax Regime">New Tax Regime</option>
                            <option value="Old Tax Regime">Old Tax Regime</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : editTab === 'bank' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
                      <input
                        value={editBankName}
                        onChange={(e) => setEditBankName(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Account Number (Masked)</label>
                      <input
                        value={editBankAcct}
                        onChange={(e) => setEditBankAcct(e.target.value)}
                        placeholder="XXXXXX4582"
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Verification Status</label>
                      <select
                        value={editBankStatus}
                        onChange={(e) =>
                          setEditBankStatus(e.target.value as 'verified' | 'pending' | 'update_requested')
                        }
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="verified">Verified</option>
                        <option value="pending">Pending</option>
                        <option value="update_requested">Update Requested</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact Name</label>
                      <input
                        value={editEmergencyName}
                        onChange={(e) => setEditEmergencyName(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact Phone</label>
                      <input
                        value={editEmergencyPhone}
                        onChange={(e) => setEditEmergencyPhone(e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Group</label>
                      <input
                        value={editBlood}
                        onChange={(e) => setEditBlood(e.target.value)}
                        placeholder="O+"
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div
                      className={`p-5 rounded-xl border ${
                        editActive
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-red-50 border-red-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {editActive
                              ? lang === 'hi'
                                ? 'वर्कर अभी सक्रिय (Active) है'
                                : 'Worker is Currently Active'
                              : lang === 'hi'
                                ? 'वर्कर अभी निष्क्रिय (Inactive) है'
                                : 'Worker is Currently Inactive'}
                          </p>
                          <p className="text-xs text-slate-600 mt-1">
                            {editActive
                              ? 'Active workers show up in daily attendance, payroll, and site rosters.'
                              : 'Inactive workers stay archived with full history and can be reactivated anytime.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditActive((v) => !v)}
                          className={`h-10 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                            editActive
                              ? 'bg-red-700 hover:bg-red-800 text-white'
                              : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{editActive ? 'Mark Inactive' : 'Mark Active'}</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'hi' ? 'स्थिति बदलाव का कारण (वैकल्पिक)' : 'Status Note / Reason (Optional)'}
                      </label>
                      <input
                        value={statusReason}
                        onChange={(e) => setStatusReason(e.target.value)}
                        placeholder={
                          lang === 'hi'
                            ? 'जैसे: छुट्टी पर / काम छोड़ दिया / साइट ट्रांसफर'
                            : 'e.g. Left site / On long leave / Transferred'
                        }
                        className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {lang === 'hi' ? 'बंद करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-5 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {busy ? '...' : lang === 'hi' ? 'लाइव सेव करें' : 'Save Live Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Centered Desktop Modal: Worker Profile, KYC & Full Histories (PDF §2) */}
      {kycWorker ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-modal-pop max-h-[88vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">{kycWorker.fullName} — {lang === 'hi' ? 'पूर्ण प्रोफाइल व इतिहास' : 'Profile & History'}</h3>
                <p className="text-xs font-mono text-slate-500">
                  {kycWorker.employeeCode} · {kycWorker.siteName} · {kycWorker.supervisorName || 'No Supervisor'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setKycWorker(null);
                  setKycTab('kyc');
                }}
                className="h-8 w-8 rounded-lg hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-3 border-b border-slate-200 bg-white flex flex-wrap gap-1.5 shrink-0">
              {(
                [
                  { id: 'kyc' as const, label: lang === 'hi' ? 'KYC व प्रोफाइल' : 'KYC & Profile' },
                  {
                    id: 'attendance' as const,
                    label: `${lang === 'hi' ? 'हाजिरी' : 'Attendance'} (${attendance.filter((a) => a.ownerId === kycWorker.ownerId).length})`,
                  },
                  {
                    id: 'advance' as const,
                    label: `${lang === 'hi' ? 'एडवांस' : 'Advances'} (${requests.filter((r) => r.ownerId === kycWorker.ownerId && (r.requestType === 'advance' || r.requestType === 'urgent_money')).length})`,
                  },
                  {
                    id: 'complaints' as const,
                    label: `${lang === 'hi' ? 'शिकायतें' : 'Complaints'} (${complaints.filter((c) => c.ownerId === kycWorker.ownerId).length})`,
                  },
                ]
              ).map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setKycTab(tb.id)}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    kycTab === tb.id
                      ? 'border-[#0F1B2D] text-[#0F1B2D]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {kycTab === 'kyc' ? (
                <div className="space-y-2 text-sm">
                  {[
                    ['Designation / Dept', `${kycWorker.designation} · ${stripOnboardingTag(kycWorker.department)}`],
                    ['Supervisor', `${kycWorker.supervisorName || '—'} (${kycWorker.supervisorPhone || '—'})`],
                    ['Joining Date', kycWorker.joiningDate || '—'],
                    ['PF Number', kycExt?.pfNumber],
                    ['ESIC Number', kycExt?.esicNumber],
                    ['UAN Number', kycExt?.uanNumber],
                    ['PAN Number', kycExt?.panNumber],
                    ['Aadhaar (Masked)', kycExt?.aadhaarMasked],
                    ['Bank Name', kycWorker.bankName || kycExt?.bankName],
                    ['Bank A/C', kycWorker.bankAccountMasked || kycExt?.bankAccountNumber],
                    ['IFSC Code', kycExt?.ifscCode],
                    ['Emergency Contact', `${kycWorker.emergencyContactName || '—'} (${kycWorker.emergencyContactPhone || '—'})`],
                    ['Blood Group', kycWorker.bloodGroup || '—'],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                      <span className="text-xs font-medium text-slate-500">{String(k)}</span>
                      <span className="text-xs font-mono font-semibold text-slate-900">
                        {v ? String(v) : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {kycTab === 'attendance' ? (
                (() => {
                  const rows = attendance
                    .filter((a) => a.ownerId === kycWorker.ownerId)
                    .sort((a, b) => b.date.localeCompare(a.date));
                  if (rows.length === 0) {
                    return <p className="text-xs text-slate-500 py-4">{lang === 'hi' ? 'कोई हाजिरी रिकॉर्ड नहीं मिला।' : 'No attendance records found for this worker.'}</p>;
                  }
                  return (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                          <th className="py-2 pr-2">Date</th>
                          <th className="py-2 px-2">Status</th>
                          <th className="py-2 px-2">Duty / OT</th>
                          <th className="py-2 pl-2 text-right">Earning</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {rows.slice(0, 40).map((a) => (
                          <tr key={a.id}>
                            <td className="py-2 pr-2">{a.date}</td>
                            <td className="py-2 px-2 uppercase font-bold">{a.status}</td>
                            <td className="py-2 px-2">{a.dutyHours}h / +{a.otHours}h</td>
                            <td className="py-2 pl-2 text-right">{formatINR(a.grossEarning)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()
              ) : null}

              {kycTab === 'advance' ? (
                (() => {
                  const rows = requests.filter(
                    (r) => r.ownerId === kycWorker.ownerId && (r.requestType === 'advance' || r.requestType === 'urgent_money')
                  );
                  if (rows.length === 0) {
                    return <p className="text-xs text-slate-500 py-4">{lang === 'hi' ? 'कोई एडवांस इतिहास नहीं है।' : 'No advance or emergency money requests found.'}</p>;
                  }
                  return (
                    <ul className="divide-y divide-slate-100 text-xs">
                      {rows.map((r) => (
                        <li key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">
                              {r.requestType === 'urgent_money' ? 'URGENT · ' : ''}{formatINR(r.amount)} — <span className="uppercase">{r.status}</span>
                            </p>
                            <p className="text-slate-600">{r.reason}</p>
                            <p className="text-[10px] font-mono text-slate-400">{r.targetDate}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  );
                })()
              ) : null}

              {kycTab === 'complaints' ? (
                (() => {
                  const rows = complaints.filter((c) => c.ownerId === kycWorker.ownerId);
                  if (rows.length === 0) {
                    return <p className="text-xs text-slate-500 py-4">{lang === 'hi' ? 'कोई शिकायत इतिहास नहीं है।' : 'No general complaints recorded for this worker.'}</p>;
                  }
                  return (
                    <ul className="divide-y divide-slate-100 text-xs">
                      {rows.map((c) => (
                        <li key={c.id} className="py-2.5 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-slate-800">{c.trackingCode} · {c.category.replaceAll('_', ' ')}</span>
                            <span className="uppercase font-bold text-amber-700">{c.status}</span>
                          </div>
                          <p className="text-slate-600">{c.description}</p>
                          {c.resolutionNote ? <p className="text-emerald-700 font-medium">Resolution: {c.resolutionNote}</p> : null}
                        </li>
                      ))}
                    </ul>
                  );
                })()
              ) : null}
            </div>

            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = kycWorker;
                    setKycWorker(null);
                    setIdCardWorker(target);
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                >
                  {lang === 'hi' ? 'ID कार्ड देखें' : 'View ID Card'}
                </button>
                {onOpenDocs ? (
                  <button
                    type="button"
                    onClick={() => {
                      setKycWorker(null);
                      onOpenDocs();
                    }}
                    className="h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'hi' ? 'दस्तावेज़ अपलोड करें' : 'Upload / Manage Docs'}
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  setKycWorker(null);
                  setKycTab('kyc');
                }}
                className="h-9 px-4 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {idCardWorker ? (
        <WorkerIdCardModal worker={idCardWorker} onClose={() => setIdCardWorker(null)} />
      ) : null}

      {showCsvImport ? (
        <BulkCsvWorkerImportModal
          workers={workers}
          roster={roster}
          defaultSiteId={defaultSiteId}
          defaultSiteName={defaultSiteName}
          onImportWorker={onAddRosterWorker}
          onClose={() => setShowCsvImport(false)}
        />
      ) : null}
    </div>
  );
}
