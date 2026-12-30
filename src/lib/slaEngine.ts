import { getMillis, type WorkerComplaint, type WorkerRequest } from '../types';

export interface SlaConfig {
  emergencyMoneyHours: number;
  complaintHours: number;
  ppeHours: number;
  normalRequestHours: number;
  supervisorAutoEscalateHours: number;
  autoEscalateEnabled: boolean;
}

export const DEFAULT_SLA_CONFIG: SlaConfig = {
  emergencyMoneyHours: 1,
  complaintHours: 1,
  ppeHours: 24,
  normalRequestHours: 4,
  supervisorAutoEscalateHours: 2,
  autoEscalateEnabled: true,
};

const SLA_STORAGE_KEY = 'svr_sla_config_v1';
const AUDIT_STORAGE_KEY = 'svr_audit_log_v1';

export function loadSlaConfig(): SlaConfig {
  try {
    const raw = window.localStorage.getItem(SLA_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SLA_CONFIG };
    const parsed = JSON.parse(raw) as Partial<SlaConfig>;
    return {
      emergencyMoneyHours: Math.max(0.5, Number(parsed.emergencyMoneyHours) || DEFAULT_SLA_CONFIG.emergencyMoneyHours),
      complaintHours: Math.max(0.5, Number(parsed.complaintHours) || DEFAULT_SLA_CONFIG.complaintHours),
      ppeHours: Math.max(1, Number(parsed.ppeHours) || DEFAULT_SLA_CONFIG.ppeHours),
      normalRequestHours: Math.max(0.5, Number(parsed.normalRequestHours) || DEFAULT_SLA_CONFIG.normalRequestHours),
      supervisorAutoEscalateHours: Math.max(0.5, Number(parsed.supervisorAutoEscalateHours) || DEFAULT_SLA_CONFIG.supervisorAutoEscalateHours),
      autoEscalateEnabled: parsed.autoEscalateEnabled ?? DEFAULT_SLA_CONFIG.autoEscalateEnabled,
    };
  } catch {
    return { ...DEFAULT_SLA_CONFIG };
  }
}

export function saveSlaConfig(config: SlaConfig): void {
  try {
    window.localStorage.setItem(SLA_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
  void import('./cloudSync').then(({ trySyncSlaConfigToCloud }) =>
    trySyncSlaConfigToCloud(config, 'admin')
  );
}

export function getTargetSlaHoursForRequest(
  requestType: WorkerRequest['requestType'],
  config: SlaConfig = loadSlaConfig()
): number {
  switch (requestType) {
    case 'urgent_money':
    case 'medical_emergency':
      return config.emergencyMoneyHours;
    case 'safety_ppe':
      return config.ppeHours;
    case 'room_facility':
      return config.complaintHours;
    default:
      return config.normalRequestHours;
  }
}

export interface SlaEvaluation {
  targetHours: number;
  elapsedMinutes: number;
  remainingMinutes: number;
  isOverdue: boolean;
  needsSupervisorEscalation: boolean;
  progressPct: number;
  labelEn: string;
  labelHi: string;
}

export function evaluateRequestSla(
  req: Pick<WorkerRequest, 'requestType' | 'slaHours' | 'createdAt' | 'status' | 'adminNote'>,
  config: SlaConfig = loadSlaConfig(),
  nowMs: number = Date.now()
): SlaEvaluation {
  const configuredHours = getTargetSlaHoursForRequest(req.requestType, config);
  const targetHours = req.slaHours > 0 ? Math.min(req.slaHours, configuredHours) : configuredHours;
  const elapsedMinutes = Math.max(0, Math.floor((nowMs - getMillis(req.createdAt)) / 60000));
  const targetMinutes = Math.max(1, Math.round(targetHours * 60));
  const remainingMinutes = targetMinutes - elapsedMinutes;
  const isTerminal = ['approved', 'rejected', 'confirmed', 'resolved', 'cancelled'].includes(req.status);
  const isOverdue = !isTerminal && (req.status === 'escalated' || remainingMinutes <= 0);
  const forwardedToHrOrAdmin = /\[FWD:(HR|ADMIN)\]/i.test(req.adminNote || '');
  const autoEscMinutes = Math.round(config.supervisorAutoEscalateHours * 60);
  const needsSupervisorEscalation =
    config.autoEscalateEnabled &&
    !isTerminal &&
    req.status === 'pending' &&
    !forwardedToHrOrAdmin &&
    elapsedMinutes >= autoEscMinutes;

  const progressPct = Math.min(100, Math.round((elapsedMinutes / targetMinutes) * 100));

  const fmtDuration = (mins: number) => {
    const abs = Math.abs(mins);
    if (abs < 60) return `${abs}m`;
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  };

  if (isTerminal) {
    return {
      targetHours,
      elapsedMinutes,
      remainingMinutes: 0,
      isOverdue: false,
      needsSupervisorEscalation: false,
      progressPct: 100,
      labelEn: `Closed (${fmtDuration(elapsedMinutes)})`,
      labelHi: `पूर्ण (${fmtDuration(elapsedMinutes)})`,
    };
  }

  if (remainingMinutes <= 0) {
    return {
      targetHours,
      elapsedMinutes,
      remainingMinutes,
      isOverdue: true,
      needsSupervisorEscalation,
      progressPct: 100,
      labelEn: `Overdue by ${fmtDuration(remainingMinutes)}`,
      labelHi: `समय सीमा से ${fmtDuration(remainingMinutes)} देर`,
    };
  }

  return {
    targetHours,
    elapsedMinutes,
    remainingMinutes,
    isOverdue: false,
    needsSupervisorEscalation,
    progressPct,
    labelEn: `${fmtDuration(remainingMinutes)} left (SLA ${targetHours}h)`,
    labelHi: `${fmtDuration(remainingMinutes)} शेष (${targetHours}घं लक्ष्य)`,
  };
}

export function evaluateComplaintSla(
  cmp: Pick<WorkerComplaint, 'slaHours' | 'createdAt' | 'status'>,
  config: SlaConfig = loadSlaConfig(),
  nowMs: number = Date.now()
): SlaEvaluation {
  const targetHours = cmp.slaHours > 0 ? cmp.slaHours : config.complaintHours;
  const elapsedMinutes = Math.max(0, Math.floor((nowMs - getMillis(cmp.createdAt)) / 60000));
  const targetMinutes = Math.max(1, Math.round(targetHours * 60));
  const remainingMinutes = targetMinutes - elapsedMinutes;
  const isTerminal = cmp.status === 'resolved';
  const isOverdue = !isTerminal && (cmp.status === 'escalated' || remainingMinutes <= 0);
  const autoEscMinutes = Math.round(config.supervisorAutoEscalateHours * 60);
  const needsSupervisorEscalation =
    config.autoEscalateEnabled && !isTerminal && cmp.status === 'open' && elapsedMinutes >= autoEscMinutes;

  const fmtDuration = (mins: number) => {
    const abs = Math.abs(mins);
    if (abs < 60) return `${abs}m`;
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  };

  if (isTerminal) {
    return {
      targetHours,
      elapsedMinutes,
      remainingMinutes: 0,
      isOverdue: false,
      needsSupervisorEscalation: false,
      progressPct: 100,
      labelEn: `Resolved`,
      labelHi: `हल हुआ`,
    };
  }

  return {
    targetHours,
    elapsedMinutes,
    remainingMinutes,
    isOverdue,
    needsSupervisorEscalation,
    progressPct: Math.min(100, Math.round((elapsedMinutes / targetMinutes) * 100)),
    labelEn: remainingMinutes <= 0 ? `Overdue by ${fmtDuration(remainingMinutes)}` : `${fmtDuration(remainingMinutes)} left (SLA ${targetHours}h)`,
    labelHi: remainingMinutes <= 0 ? `${fmtDuration(remainingMinutes)} देर` : `${fmtDuration(remainingMinutes)} शेष (${targetHours}घं लक्ष्य)`,
  };
}

export interface ParsedPaymentMeta {
  approvedAmount?: number;
  utr?: string;
  stage?: 'SUPERVISOR' | 'HR' | 'ADMIN';
  cleanNote: string;
}

export function formatActionNote(
  note: string,
  meta?: { approvedAmount?: number; utr?: string; stage?: 'SUPERVISOR' | 'HR' | 'ADMIN' }
): string {
  const parts: string[] = [];
  if (meta?.stage) parts.push(`[FWD:${meta.stage}]`);
  if (meta?.approvedAmount && meta.approvedAmount > 0) parts.push(`[APPROVED:₹${meta.approvedAmount}]`);
  if (meta?.utr && meta.utr.trim()) parts.push(`[UTR:${meta.utr.trim().slice(0, 40)}]`);
  if (note.trim()) parts.push(note.trim());
  return parts.join(' ').slice(0, 300);
}

export function parsePaymentMeta(adminNote: string): ParsedPaymentMeta {
  const raw = adminNote || '';
  const stageMatch = raw.match(/\[FWD:(SUPERVISOR|HR|ADMIN)\]/i);
  const amtMatch = raw.match(/\[APPROVED:₹?(\d+(?:\.\d+)?)\]/i);
  const utrMatch = raw.match(/\[UTR:([^\]]+)\]/i);
  const cleanNote = raw
    .replace(/\[FWD:(SUPERVISOR|HR|ADMIN)\]/gi, '')
    .replace(/\[APPROVED:₹?\d+(?:\.\d+)?\]/gi, '')
    .replace(/\[UTR:[^\]]+\]/gi, '')
    .trim();
  return {
    stage: stageMatch ? (stageMatch[1].toUpperCase() as 'SUPERVISOR' | 'HR' | 'ADMIN') : undefined,
    approvedAmount: amtMatch ? Number(amtMatch[1]) : undefined,
    utr: utrMatch ? utrMatch[1].trim() : undefined,
    cleanNote,
  };
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: 'worker' | 'supervisor' | 'hr' | 'admin' | 'system';
  action: string;
  entityType: 'request' | 'complaint' | 'confidential' | 'attendance' | 'salary' | 'sla_config';
  entityId: string;
  details: string;
}

export function loadAuditLogs(): AuditLogEntry[] {
  try {
    const raw = window.localStorage.getItem(AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 200) : [];
  } catch {
    return [];
  }
}

export function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
  try {
    const existing = loadAuditLogs();
    const next: AuditLogEntry = {
      id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    window.localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify([next, ...existing].slice(0, 200)));
    void import('./cloudSync').then(({ trySyncAuditLogToCloud }) => trySyncAuditLogToCloud(next));
  } catch {
    // Ignore storage errors
  }
}
