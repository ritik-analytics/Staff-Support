import { useMemo, useState } from 'react';
import { Folder, Plus, Search, Trash2, Users, X } from 'lucide-react';
import {
  addSuperlaborSite,
  deleteSuperlaborSite,
  loadSuperlaborState,
  type WageUnit,
} from '../../lib/superlaborStore';
import type { AttendanceRecord, Lang, WorkerProfile } from '../../types';
import { BottomSheet, formatINR } from '../ui/Primitives';

export function SupervisorSitesView({
  lang,
  activeSiteId,
  activeSiteName,
  workers,
  attendance,
  onOpenSiteAttendance,
}: {
  lang: Lang;
  activeSiteId: string;
  activeSiteName: string;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  onOpenSiteAttendance: () => void;
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [search, setSearch] = useState('');
  const [version, setVersion] = useState(0);
  const [showCreate, setShowCreate] = useState(false);

  const [siteName, setSiteName] = useState('');
  const [wageUnit, setWageUnit] = useState<WageUnit>('daily');
  const [defaultWage, setDefaultWage] = useState('600');
  const [defaultHours, setDefaultHours] = useState('8');
  const [defaultOt, setDefaultOt] = useState('100');

  const state = useMemo(() => loadSuperlaborState(), [version]);

  const sites = useMemo(() => {
    const merged = [...state.sites];
    if (activeSiteId && !merged.some((s) => s.id === activeSiteId)) {
      merged.unshift({
        id: activeSiteId,
        name: activeSiteName || activeSiteId,
        wageUnit: 'daily',
        defaultDailyWage: 600,
        defaultHoursPerDay: 8,
        defaultOtRatePerHour: 100,
        createdAt: new Date().toISOString(),
      });
    }
    const q = search.trim().toLowerCase();
    if (!q) return merged;
    return merged.filter(
      (s) => s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
    );
  }, [state.sites, activeSiteId, activeSiteName, search]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) return;
    addSuperlaborSite({
      name: siteName.trim(),
      wageUnit,
      defaultDailyWage: Number(defaultWage || 600),
      defaultHoursPerDay: Number(defaultHours || 8),
      defaultOtRatePerHour: Number(defaultOt || 100),
    });
    setSiteName('');
    setShowCreate(false);
    setVersion((v) => v + 1);
  };

  return (
    <div className="space-y-4 pb-16">
      {/* Dark Sites Header (Exact Superlabor Page 1!) */}
      <div className="bg-[#080D1A] text-white rounded-2xl p-4 sm:p-5 space-y-3.5">
        <h2 className="text-xl font-extrabold tracking-tight">
          {lang === 'hi' ? 'साइट्स (Sites)' : 'Sites'}
        </h2>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'hi' ? 'साइट खोजें...' : 'Search sites...'}
            className="w-full h-11 pl-9 pr-8 rounded-xl bg-white/10 border border-white/10 text-sm text-white placeholder:text-slate-400 outline-none"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>
      </div>

      {sites.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Folder className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-base font-bold text-slate-900">
            {lang === 'hi' ? 'अभी कोई साइट नहीं है' : 'No sites yet'}
          </p>
          <p className="text-xs text-slate-500">
            {lang === 'hi' ? 'पहली साइट बनाने के लिए + बटन दबाएं' : 'Tap the + button to create your first site'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sites.map((site) => {
            const siteWorkers = workers.filter((w) => w.siteId === site.id);
            const presentToday = attendance.filter(
              (a) =>
                a.date === todayIso &&
                (a.siteId === site.id || siteWorkers.some((w) => w.ownerId === a.ownerId)) &&
                (a.status === 'present' || a.status === 'half_day')
            ).length;
            const isActive = site.id === activeSiteId;

            return (
              <div
                key={site.id}
                className={`bg-white border rounded-2xl p-4 space-y-3 ${
                  isActive ? 'border-[#080D1A] ring-1 ring-[#080D1A]/10' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                      <Folder className="w-5 h-5 text-[#080D1A]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{site.name}</p>
                      <p className="text-[11px] font-mono text-slate-500 truncate">
                        {formatINR(site.defaultDailyWage)}/{site.wageUnit === 'hourly' ? 'hr' : 'day'} ·{' '}
                        {site.defaultHoursPerDay}h · OT {formatINR(site.defaultOtRatePerHour)}/h
                      </p>
                    </div>
                  </div>
                  {site.id !== 'site_sector18_plant' ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteSuperlaborSite(site.id);
                        setVersion((v) => v + 1);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : null}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                    <Users className="w-3.5 h-3.5" />
                    {siteWorkers.length} {lang === 'hi' ? 'लेबर' : 'labors'} ·{' '}
                    <strong className="text-emerald-700">{presentToday} P</strong>
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSiteAttendance}
                    className="min-h-[32px] px-3 rounded-lg bg-[#080D1A] text-white text-[11px] font-bold cursor-pointer"
                  >
                    {lang === 'hi' ? 'हाजिरी खोलें' : 'Mark Attendance'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating + Button */}
      <button
        type="button"
        onClick={() => setShowCreate(true)}
        className="fixed bottom-20 right-5 lg:bottom-8 lg:right-8 w-14 h-14 rounded-2xl bg-[#080D1A] hover:bg-[#141E38] text-white shadow-xl flex items-center justify-center z-30 cursor-pointer"
        aria-label="Create site"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Create Site Sheet (Exact Superlabor Page 2!) */}
      <BottomSheet
        open={showCreate}
        title={lang === 'hi' ? 'नई साइट बनाएं' : 'Create Site'}
        onClose={() => setShowCreate(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'प्रोजेक्ट / साइट नाम *' : 'Project Name *'}
            </label>
            <input
              type="text"
              required
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder={lang === 'hi' ? 'जैसे: Sector 45 Tower B' : 'Enter project name'}
              className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'डिफ़ॉल्ट वेतन इकाई' : 'Default Wage Unit'}
            </label>
            <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
              {(['daily', 'hourly'] as WageUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setWageUnit(u)}
                  className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                    wageUnit === u ? 'bg-[#080D1A] text-white' : 'text-slate-600'
                  }`}
                >
                  {u === 'daily' ? (lang === 'hi' ? 'दैनिक (Daily)' : 'Daily') : lang === 'hi' ? 'घंटे (Hourly)' : 'Hourly'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {wageUnit === 'hourly' ? '₹ / hr' : '₹ / day'}
              </label>
              <input
                type="number"
                value={defaultWage}
                onChange={(e) => setDefaultWage(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'hi' ? 'घंटे / दिन' : 'Hours / Day'}
              </label>
              <input
                type="number"
                value={defaultHours}
                onChange={(e) => setDefaultHours(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'hi' ? 'डिफ़ॉल्ट ओवरटाइम दर (₹/घंटा)' : 'Default Overtime Salary / Hour'}
            </label>
            <input
              type="number"
              value={defaultOt}
              onChange={(e) => setDefaultOt(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-2xl bg-[#080D1A] text-white text-sm font-bold cursor-pointer"
          >
            {lang === 'hi' ? 'साइट बनाएं' : 'Create Site'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
