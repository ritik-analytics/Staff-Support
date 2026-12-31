export type WageUnit = 'daily' | 'hourly';

export interface SuperlaborSite {
  id: string;
  name: string;
  wageUnit: WageUnit;
  defaultDailyWage: number;
  defaultHoursPerDay: number;
  defaultOtRatePerHour: number;
  createdAt: string;
}

export interface CashbookEntry {
  id: string;
  siteId: string;
  type: 'income' | 'expense';
  amount: number;
  title: string;
  workerId?: string;
  workerName?: string;
  date: string; // YYYY-MM-DD
  source: 'manual' | 'auto_salary' | 'auto_advance';
  createdAt: string;
}

export interface AdvanceEntry {
  id: string;
  workerId: string;
  workerName: string;
  siteId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  note: string;
  createdAt: string;
}

export interface SalaryPaymentEntry {
  id: string;
  workerId: string;
  workerName: string;
  siteId: string;
  periodKey: string; // e.g. 2026-12 or W2026-12-28
  salaryPaid: number;
  advanceRecovered: number;
  date: string;
  mode: 'cash' | 'upi' | 'bank';
}

interface SuperlaborState {
  sites: SuperlaborSite[];
  cashbook: CashbookEntry[];
  advances: AdvanceEntry[];
  extraDays: Record<string, number>; // `${workerId}_${date}` => 1 | 2 | 3
  workerUpi: Record<string, string>; // workerId => upiId
  workerWageUnit: Record<string, WageUnit>; // workerId => daily | hourly
  salaryPayments: SalaryPaymentEntry[];
}

const STORAGE_KEY = 'svr_superlabor_state_v1';

const DEFAULT_STATE: SuperlaborState = {
  sites: [
    {
      id: 'site_sector18_plant',
      name: 'SVR Sector 18 Industrial Plant',
      wageUnit: 'daily',
      defaultDailyWage: 600,
      defaultHoursPerDay: 8,
      defaultOtRatePerHour: 100,
      createdAt: new Date().toISOString(),
    },
  ],
  cashbook: [],
  advances: [],
  extraDays: {},
  workerUpi: {},
  workerWageUnit: {},
  salaryPayments: [],
};

export function loadSuperlaborState(): SuperlaborState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<SuperlaborState>;
    return {
      sites: Array.isArray(parsed.sites) && parsed.sites.length > 0 ? parsed.sites : DEFAULT_STATE.sites,
      cashbook: Array.isArray(parsed.cashbook) ? parsed.cashbook : [],
      advances: Array.isArray(parsed.advances) ? parsed.advances : [],
      extraDays: parsed.extraDays && typeof parsed.extraDays === 'object' ? parsed.extraDays : {},
      workerUpi: parsed.workerUpi && typeof parsed.workerUpi === 'object' ? parsed.workerUpi : {},
      workerWageUnit:
        parsed.workerWageUnit && typeof parsed.workerWageUnit === 'object'
          ? parsed.workerWageUnit
          : {},
      salaryPayments: Array.isArray(parsed.salaryPayments) ? parsed.salaryPayments : [],
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveSuperlaborState(state: SuperlaborState): SuperlaborState {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
  return state;
}

export function addSuperlaborSite(
  site: Omit<SuperlaborSite, 'id' | 'createdAt'>
): SuperlaborSite[] {
  const state = loadSuperlaborState();
  const slug = site.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  const id = `site_${slug || Date.now().toString(36)}`;
  if (!state.sites.some((s) => s.id === id)) {
    state.sites.unshift({
      ...site,
      id,
      createdAt: new Date().toISOString(),
    });
    saveSuperlaborState(state);
  }
  return state.sites;
}

export function deleteSuperlaborSite(id: string): SuperlaborSite[] {
  const state = loadSuperlaborState();
  if (id === 'site_sector18_plant') return state.sites;
  state.sites = state.sites.filter((s) => s.id !== id);
  saveSuperlaborState(state);
  return state.sites;
}

export function setWorkerExtraDay(workerId: string, date: string, multiplier: number): void {
  const state = loadSuperlaborState();
  const key = `${workerId}_${date}`;
  if (multiplier <= 1) {
    delete state.extraDays[key];
  } else {
    state.extraDays[key] = Math.min(5, Math.max(2, Math.round(multiplier)));
  }
  saveSuperlaborState(state);
}

export function getWorkerExtraDay(workerId: string, date: string): number {
  const state = loadSuperlaborState();
  return state.extraDays[`${workerId}_${date}`] || 1;
}

export function setWorkerPaymentMeta(
  workerId: string,
  meta: { upiId?: string; wageUnit?: WageUnit }
): void {
  const state = loadSuperlaborState();
  if (meta.upiId !== undefined) state.workerUpi[workerId] = meta.upiId.trim();
  if (meta.wageUnit) state.workerWageUnit[workerId] = meta.wageUnit;
  saveSuperlaborState(state);
}

export function getWorkerUpi(workerId: string): string {
  return loadSuperlaborState().workerUpi[workerId] || '';
}

export function recordWorkerAdvance(input: {
  workerId: string;
  workerName: string;
  siteId: string;
  siteName: string;
  date: string;
  amount: number;
  note?: string;
}): SuperlaborState {
  const state = loadSuperlaborState();
  const idx = state.advances.findIndex(
    (a) => a.workerId === input.workerId && a.date === input.date
  );
  if (input.amount <= 0) {
    if (idx >= 0) {
      const removed = state.advances[idx];
      state.advances.splice(idx, 1);
      state.cashbook = state.cashbook.filter(
        (c) =>
          !(
            c.source === 'auto_advance' &&
            c.workerId === removed.workerId &&
            c.date === removed.date
          )
      );
    }
    return saveSuperlaborState(state);
  }

  const adv: AdvanceEntry = {
    id: idx >= 0 ? state.advances[idx].id : `adv_${Date.now().toString(36)}`,
    workerId: input.workerId,
    workerName: input.workerName,
    siteId: input.siteId,
    date: input.date,
    amount: Math.round(input.amount),
    note: input.note || 'Site advance',
    createdAt: new Date().toISOString(),
  };

  if (idx >= 0) state.advances[idx] = adv;
  else state.advances.unshift(adv);

  // Auto-sync Cashbook expense entry
  const cbIdx = state.cashbook.findIndex(
    (c) => c.source === 'auto_advance' && c.workerId === input.workerId && c.date === input.date
  );
  const cbEntry: CashbookEntry = {
    id: cbIdx >= 0 ? state.cashbook[cbIdx].id : `cb_adv_${Date.now().toString(36)}`,
    siteId: input.siteId,
    type: 'expense',
    amount: Math.round(input.amount),
    title: `Advance to ${input.workerName} (${input.siteName})`,
    workerId: input.workerId,
    workerName: input.workerName,
    date: input.date,
    source: 'auto_advance',
    createdAt: new Date().toISOString(),
  };
  if (cbIdx >= 0) state.cashbook[cbIdx] = cbEntry;
  else state.cashbook.unshift(cbEntry);

  return saveSuperlaborState(state);
}

export function addCashbookEntry(input: Omit<CashbookEntry, 'id' | 'createdAt'>): CashbookEntry[] {
  const state = loadSuperlaborState();
  state.cashbook.unshift({
    ...input,
    id: `cb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    amount: Math.max(0, Math.round(input.amount)),
    createdAt: new Date().toISOString(),
  });
  saveSuperlaborState(state);
  return state.cashbook;
}

export function deleteCashbookEntry(id: string): CashbookEntry[] {
  const state = loadSuperlaborState();
  state.cashbook = state.cashbook.filter((c) => c.id !== id);
  saveSuperlaborState(state);
  return state.cashbook;
}

export function recordSalaryPayment(input: {
  workerId: string;
  workerName: string;
  siteId: string;
  siteName: string;
  periodKey: string;
  salaryPaid: number;
  advanceRecovered: number;
  date: string;
  mode: 'cash' | 'upi' | 'bank';
}): SuperlaborState {
  const state = loadSuperlaborState();
  const netPaid = Math.max(0, Math.round(input.salaryPaid));
  state.salaryPayments.unshift({
    id: `pay_${Date.now().toString(36)}`,
    workerId: input.workerId,
    workerName: input.workerName,
    siteId: input.siteId,
    periodKey: input.periodKey,
    salaryPaid: netPaid,
    advanceRecovered: Math.max(0, Math.round(input.advanceRecovered)),
    date: input.date,
    mode: input.mode,
  });

  if (netPaid > 0) {
    state.cashbook.unshift({
      id: `cb_sal_${Date.now().toString(36)}`,
      siteId: input.siteId,
      type: 'expense',
      amount: netPaid,
      title: `Payment to ${input.workerName} for ${input.siteName} on ${input.date}`,
      workerId: input.workerId,
      workerName: input.workerName,
      date: input.date,
      source: 'auto_salary',
      createdAt: new Date().toISOString(),
    });
  }

  return saveSuperlaborState(state);
}

export function getMonthDates(year: number, monthIndex: number): string[] {
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= days; d++) {
    out.push(`${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return out;
}

export function getWeekDates(anchorIso: string): string[] {
  const d = new Date(`${anchorIso}T00:00:00`);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMon);
  const out: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(d);
    cur.setDate(d.getDate() + i);
    out.push(cur.toISOString().slice(0, 10));
  }
  return out;
}
