import { useEffect, useState } from 'react';
import { Plus, Shield, Trash2 } from 'lucide-react';
import {
  loadSubAdmins,
  ROLE_META,
  saveSubAdmins,
  syncSubAdminsFromCloud,
  type SubAdminMember,
  type SubAdminRole,
} from '../../lib/rbacStore';
import type { Lang } from '../../types';

export function AdminRolesView({
  lang,
  primaryAdminEmail,
  availableSites,
}: {
  lang: Lang;
  primaryAdminEmail: string;
  availableSites: Array<{ id: string; name: string }>;
}) {
  const [members, setMembers] = useState<SubAdminMember[]>(() => loadSubAdmins());
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<SubAdminRole>('hr_admin');
  const [assignedSiteId, setAssignedSiteId] = useState('all');

  useEffect(() => {
    let active = true;
    void syncSubAdminsFromCloud().then((list) => {
      if (active) setMembers(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !fullName.trim()) return;
    const entry: SubAdminMember = {
      email: cleanEmail,
      fullName: fullName.trim(),
      role,
      assignedSiteId,
      status: 'active',
      updatedAt: new Date().toISOString(),
    };
    const next = [entry, ...members.filter((m) => m.email !== cleanEmail)];
    setMembers(next);
    await saveSubAdmins(next);
    setEmail('');
    setFullName('');
  };

  const handleToggleStatus = async (targetEmail: string) => {
    const next = members.map((m) =>
      m.email === targetEmail
        ? { ...m, status: (m.status === 'active' ? 'revoked' : 'active') as 'active' | 'revoked', updatedAt: new Date().toISOString() }
        : m
    );
    setMembers(next);
    await saveSubAdmins(next);
  };

  const handleDelete = async (targetEmail: string) => {
    const next = members.filter((m) => m.email !== targetEmail);
    setMembers(next);
    await saveSubAdmins(next);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <Shield className="w-6 h-6 text-amber-600" />
          <span>{lang === 'hi' ? 'सब-एडमिन रोल्स व एक्सेस कंट्रोल (RBAC)' : 'Roles & Sub-Admin Access (RBAC)'}</span>
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          {lang === 'hi'
            ? 'HR Manager, Accountant और Site Manager के लिए सीमित एक्सेस तय करें (प्राथमिक सुपर एडमिन हमेशा पूर्ण एक्सेस रखेगा)'
            : 'Assign scoped permissions for HR Managers, Accountants, and Site Managers'}
        </p>
      </div>

      {/* Role Cards Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(ROLE_META) as SubAdminRole[]).map((rKey) => {
          const meta = ROLE_META[rKey];
          return (
            <div key={rKey} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <p className="text-sm font-bold text-slate-900">
                {lang === 'hi' ? meta.labelHi : meta.labelEn}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">{meta.descEn}</p>
              <p className="text-[11px] font-mono text-amber-700 font-semibold pt-1">
                {meta.modules.length} modules enabled
              </p>
            </div>
          );
        })}
      </div>

      {/* Add Sub-Admin Form */}
      <form
        onSubmit={handleAdd}
        className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Pooja Sharma"
            className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="hr@svrengineering.in"
            className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as SubAdminRole)}
            className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold"
          >
            {(Object.keys(ROLE_META) as SubAdminRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_META[r].labelEn}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Site Scope</label>
          <select
            value={assignedSiteId}
            onChange={(e) => setAssignedSiteId(e.target.value)}
            className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs"
          >
            <option value="all">All Sites</option>
            {availableSites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="h-10 px-4 rounded-lg bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-amber-400" />
          <span>Add Role</span>
        </button>
      </form>

      {/* Active Admins Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
              <th className="py-3 px-4">Member</th>
              <th className="py-3 px-3">Role</th>
              <th className="py-3 px-3">Site Scope</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr className="bg-amber-50/40">
              <td className="py-3 px-4">
                <p className="font-bold text-slate-900">Primary Owner</p>
                <p className="font-mono text-[11px] text-slate-600">{primaryAdminEmail}</p>
              </td>
              <td className="py-3 px-3 font-semibold text-amber-900">Super Admin (Locked)</td>
              <td className="py-3 px-3 text-slate-700">All Sites</td>
              <td className="py-3 px-3">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                  Active
                </span>
              </td>
              <td className="py-3 px-4 text-right text-slate-400">Protected</td>
            </tr>
            {members.map((m) => (
              <tr key={m.email} className="hover:bg-slate-50">
                <td className="py-3 px-4">
                  <p className="font-semibold text-slate-900">{m.fullName}</p>
                  <p className="font-mono text-[11px] text-slate-500">{m.email}</p>
                </td>
                <td className="py-3 px-3 font-semibold text-slate-800">{ROLE_META[m.role].labelEn}</td>
                <td className="py-3 px-3 font-mono text-slate-600">{m.assignedSiteId}</td>
                <td className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(m.email)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase cursor-pointer ${
                      m.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {m.status}
                  </button>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(m.email)}
                    className="h-7 w-7 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
