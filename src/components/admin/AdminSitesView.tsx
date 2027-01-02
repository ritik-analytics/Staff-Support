import { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Building2, Download, Edit3, MapPin, Plus, X } from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import { logWorkerTransfer } from '../../lib/enterpriseV3Store';
import {
  loadManagedSites,
  saveManagedSites,
  syncManagedSitesFromCloud,
  type ManagedSite,
} from '../../lib/siteManagementStore';
import type { AttendanceRecord, Lang, SupervisorAssignment, WorkerProfile } from '../../types';
import { formatINR } from '../ui/Primitives';

export function AdminSitesView({
  lang,
  workers,
  attendance,
  supervisors = [],
  onTransferWorker,
}: {
  lang: Lang;
  workers: WorkerProfile[];
  attendance: AttendanceRecord[];
  supervisors?: SupervisorAssignment[];
  onTransferWorker: (worker: WorkerProfile, targetSiteId: string, targetSiteName: string) => Promise<void>;
}) {
  const [sites, setSites] = useState<ManagedSite[]>(() => loadManagedSites());
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ManagedSite>({
    id: '',
    name: '',
    address: '',
    city: 'Gurugram',
    state: 'Haryana',
    plantDept: 'Civil & Fabrication',
    siteInCharge: '',
    shiftTiming: 'General (08:00-17:00)',
    lat: 28.4817,
    lng: 77.0873,
    radiusMeters: 250,
    monthlyBudget: 500000,
    status: 'active',
    updatedAt: '',
  });
  const [transferWorkerId, setTransferWorkerId] = useState('');
  const [transferSiteId, setTransferSiteId] = useState('');
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const monthKey = today.slice(0, 7);

  useEffect(() => {
    let active = true;
    void syncManagedSitesFromCloud().then((list) => {
      if (active) setSites(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Merge any site IDs discovered from workers that aren't explicitly saved yet
  const mergedSites = useMemo(() => {
    const map = new Map<string, ManagedSite>();
    sites.forEach((s) => map.set(s.id, s));
    workers.forEach((w) => {
      if (w.siteId && !map.has(w.siteId)) {
        map.set(w.siteId, {
          id: w.siteId,
          name: w.siteName || w.siteId,
          address: 'Imported from live crew data',
          city: '—',
          state: '—',
          plantDept: 'Operations',
          siteInCharge: w.supervisorName || '—',
          shiftTiming: 'General (08:00-17:00)',
          lat: 28.4817,
          lng: 77.0873,
          radiusMeters: 250,
          monthlyBudget: 500000,
          status: 'active',
          updatedAt: new Date().toISOString(),
        });
      }
    });
    return Array.from(map.values());
  }, [sites, workers]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      id: `site_${Date.now().toString(36)}`,
      name: '',
      address: '',
      city: 'Gurugram',
      state: 'Haryana',
      plantDept: 'Civil & Fabrication',
      siteInCharge: '',
      shiftTiming: 'General (08:00-17:00)',
      lat: 28.4817,
      lng: 77.0873,
      radiusMeters: 250,
      monthlyBudget: 500000,
      status: 'active',
      updatedAt: new Date().toISOString(),
    });
    setShowForm(true);
  };

  const openEdit = (s: ManagedSite) => {
    setEditingId(s.id);
    setForm({ ...s });
    setShowForm(true);
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.id.trim()) return;
    const cleanId = form.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const updated: ManagedSite = { ...form, id: cleanId, updatedAt: new Date().toISOString() };
    const next = editingId
      ? mergedSites.map((s) => (s.id === editingId ? updated : s))
      : [updated, ...mergedSites];
    setSites(next);
    await saveManagedSites(next);
    setShowForm(false);
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = workers.find((x) => x.ownerId === transferWorkerId);
    const target = mergedSites.find((s) => s.id === transferSiteId);
    if (!w || !target) return;
    setBusy(true);
    try {
      const fromSite = w.siteName || w.siteId;
      await onTransferWorker(w, target.id, target.name);
      logWorkerTransfer({
        workerId: w.ownerId,
        workerName: w.fullName,
        employeeCode: w.employeeCode,
        fromSite,
        toSite: target.name,
        fromSupervisor: w.supervisorName || '—',
        toSupervisor: target.siteInCharge || w.supervisorName || '—',
        reason: 'Transferred from Site Management',
        actor: 'Admin Web',
      });
      setTransferWorkerId('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-amber-600" />
            <span>{lang === 'hi' ? 'साइट प्रबंधन और GPS जियोफेंस' : 'Sites & Geofence Map'}</span>
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'नई साइट जोड़ें, बजट व GPS लोकेशन सेट करें और वर्कर को 1 क्लिक में ट्रांसफर करें'
              : 'Create/edit industrial sites, preview GPS geofence map, track budget vs payroll, and transfer workers'}
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="h-9 px-4 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-amber-400" />
          <span>{lang === 'hi' ? 'नई साइट जोड़ें' : 'Add New Site'}</span>
        </button>
      </div>

      {/* Quick Worker Transfer Bar */}
      <form
        onSubmit={handleTransfer}
        className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3"
      >
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 mr-1">
          <ArrowRightLeft className="w-4 h-4 text-sky-600" />
          <span>{lang === 'hi' ? 'वर्कर ट्रांसफर:' : 'Quick Site Transfer:'}</span>
        </div>
        <select
          required
          value={transferWorkerId}
          onChange={(e) => setTransferWorkerId(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs flex-1 min-w-[200px]"
        >
          <option value="">{lang === 'hi' ? 'वर्कर चुनें...' : 'Select worker...'}</option>
          {workers.map((w) => (
            <option key={w.ownerId} value={w.ownerId}>
              {w.fullName} ({w.employeeCode}) — {w.siteName}
            </option>
          ))}
        </select>
        <select
          required
          value={transferSiteId}
          onChange={(e) => setTransferSiteId(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs flex-1 min-w-[180px]"
        >
          <option value="">{lang === 'hi' ? 'नई साइट चुनें...' : 'Select destination site...'}</option>
          {mergedSites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={busy || !transferWorkerId || !transferSiteId}
          className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          {busy ? '...' : lang === 'hi' ? 'लाइव ट्रांसफर करें' : 'Transfer Live'}
        </button>
      </form>

      {/* Sites Grid with Embedded OpenStreetMap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {mergedSites.map((site) => {
          const siteWorkers = workers.filter((w) => w.siteId === site.id);
          const crewCount = siteWorkers.length;
          const presentToday = attendance.filter(
            (a) =>
              a.date === today &&
              (a.status === 'present' || a.status === 'half_day') &&
              (a.siteId === site.id || siteWorkers.some((w) => w.ownerId === a.ownerId))
          ).length;
          const absentToday = attendance.filter(
            (a) =>
              a.date === today &&
              a.status === 'absent' &&
              (a.siteId === site.id || siteWorkers.some((w) => w.ownerId === a.ownerId))
          ).length;
          const siteSups = supervisors.filter((s) => s.assignedSiteId === site.id && s.status === 'active');
          const spend = attendance
            .filter(
              (a) =>
                a.date.startsWith(monthKey) &&
                (a.siteId === site.id || siteWorkers.some((w) => w.ownerId === a.ownerId))
            )
            .reduce((s, a) => s + (a.grossEarning || 0), 0);
          const budgetPct =
            site.monthlyBudget > 0 ? Math.min(100, Math.round((spend / site.monthlyBudget) * 100)) : 0;
          const delta = 0.008;
          const mapUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${site.lng - delta}%2C${site.lat - delta}%2C${site.lng + delta}%2C${site.lat + delta}&layer=mapnik&marker=${site.lat}%2C${site.lng}`;

          return (
            <div
              key={site.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs flex flex-col"
            >
              <div className="h-44 bg-slate-100 relative border-b border-slate-200">
                <iframe
                  title={site.name}
                  src={mapUrl}
                  className="w-full h-full border-0"
                  loading="lazy"
                />
                <span
                  className={`absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase shadow-xs ${
                    site.status === 'active'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-700 text-white'
                  }`}
                >
                  {site.status}
                </span>
              </div>

              <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{site.name}</h3>
                      <p className="text-xs font-mono text-slate-500">
                        {site.id} {site.plantDept ? `· ${site.plantDept}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            `svr-site-report-${site.id}-${today}.csv`,
                            ['Code', 'Worker Name', 'Designation', 'Mobile', 'Supervisor', 'Daily Wage'],
                            siteWorkers.map((w) => [w.employeeCode, w.fullName, w.designation, w.mobile, w.supervisorName, w.dailyWage])
                          )
                        }
                        title="Export Site Report CSV"
                        className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(site)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      {site.address}, {site.city} ({site.radiusMeters}m geofence)
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    In-charge: <strong className="text-slate-800">{site.siteInCharge || siteSups[0]?.fullName || '—'}</strong> · Shift: <span className="font-mono">{site.shiftTiming || 'General (08:00-17:00)'}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Supervisors: <span className="font-medium text-slate-700">{siteSups.map((s) => s.fullName).join(', ') || 'Unassigned'}</span>
                  </p>
                </div>

                <div className="grid grid-cols-5 gap-1.5 pt-3 border-t border-slate-100 text-center">
                  <div className="bg-slate-50 rounded-lg p-2">
                    <p className="text-[10px] text-slate-500">Crew</p>
                    <p className="text-sm font-bold font-mono text-slate-900">{crewCount}</p>
                  </div>
                  <div className="bg-emerald-50 rounded-lg p-2">
                    <p className="text-[10px] text-emerald-700">Present</p>
                    <p className="text-sm font-bold font-mono text-emerald-800">{presentToday}</p>
                  </div>
                  <div className="bg-red-50 rounded-lg p-2">
                    <p className="text-[10px] text-red-700">Absent</p>
                    <p className="text-sm font-bold font-mono text-red-800">{absentToday}</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2">
                    <p className="text-[10px] text-slate-500">Spend</p>
                    <p className="text-xs font-bold font-mono text-slate-900 mt-0.5">{formatINR(spend)}</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2">
                    <p className="text-[10px] text-slate-500">Budget</p>
                    <p className="text-xs font-bold font-mono text-slate-900 mt-0.5">{formatINR(site.monthlyBudget)}</p>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-medium text-slate-600">
                    <span>Budget Utilization</span>
                    <span className="font-mono font-bold">{budgetPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${budgetPct > 90 ? 'bg-red-600' : 'bg-emerald-600'}`}
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Site Modal */}
      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]">
          <form
            onSubmit={handleSaveSite}
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-modal-pop"
          >
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Edit Site' : 'Add New Site'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="h-8 w-8 rounded-lg hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Site Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="SVR Manesar Fabrication Unit"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Site ID *</label>
                <input
                  required
                  disabled={Boolean(editingId)}
                  value={form.id}
                  onChange={(e) => setForm({ ...form, id: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'closed' })}
                  className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  <option value="active">Active</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Plant / Department</label>
                <input
                  value={form.plantDept || ''}
                  onChange={(e) => setForm({ ...form, plantDept: e.target.value })}
                  placeholder="Fabrication & Civil"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Site In-charge</label>
                <input
                  value={form.siteInCharge || ''}
                  onChange={(e) => setForm({ ...form, siteInCharge: e.target.value })}
                  placeholder="Vikram Singh"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Shift Timing</label>
                <input
                  value={form.shiftTiming || ''}
                  onChange={(e) => setForm({ ...form, shiftTiming: e.target.value })}
                  placeholder="General (08:00-17:00)"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={form.lat}
                  onChange={(e) => setForm({ ...form, lat: Number(e.target.value) })}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={form.lng}
                  onChange={(e) => setForm({ ...form, lng: Number(e.target.value) })}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Geofence Radius (m)</label>
                <input
                  type="number"
                  min={50}
                  max={5000}
                  value={form.radiusMeters}
                  onChange={(e) => setForm({ ...form, radiusMeters: Number(e.target.value) })}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Budget (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={form.monthlyBudget}
                  onChange={(e) => setForm({ ...form, monthlyBudget: Number(e.target.value) })}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 font-mono"
                />
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-[#0F1B2D] text-white text-xs font-semibold cursor-pointer"
              >
                Save Site
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
