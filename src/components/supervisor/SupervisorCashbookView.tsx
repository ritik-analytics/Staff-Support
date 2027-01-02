import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import { downloadCsv } from '../../lib/adminService';
import {
  addCashbookEntry,
  deleteCashbookEntry,
  getWeekDates,
  loadSuperlaborState,
} from '../../lib/superlaborStore';
import type { Lang } from '../../types';
import { BottomSheet, formatINR } from '../ui/Primitives';

function compactINR(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return formatINR(n);
}

export function SupervisorCashbookView({
  lang,
  siteId,
  siteName,
}: {
  lang: Lang;
  siteId: string;
  siteName: string;
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const now = new Date();

  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(todayIso);
  const [monthYear, setMonthYear] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [version, setVersion] = useState(0);
  const [showAdd, setShowAdd] = useState(false);

  const [entryType, setEntryType] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [entryDate, setEntryDate] = useState(todayIso);

  const state = useMemo(() => loadSuperlaborState(), [version]);

  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const monthPrefix = `${monthYear.year}-${String(monthYear.month + 1).padStart(2, '0')}`;

  const periodLabel = useMemo(() => {
    if (period === 'month') {
      return new Date(monthYear.year, monthYear.month, 1).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      });
    }
    const s = new Date(`${weekDates[0]}T00:00:00`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const e = new Date(`${weekDates[6]}T00:00:00`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return `${s} – ${e}`;
  }, [period, weekDates, monthYear]);

  const scopedEntries = useMemo(() => {
    return state.cashbook.filter((c) => {
      if (siteId && siteId !== 'all' && c.siteId && c.siteId !== siteId) return false;
      if (period === 'week') return c.date >= weekDates[0] && c.date <= weekDates[6];
      return c.date.startsWith(monthPrefix);
    });
  }, [state.cashbook, siteId, period, weekDates, monthPrefix]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    scopedEntries.forEach((c) => {
      if (c.type === 'income') income += c.amount;
      else expense += c.amount;
    });
    return { income, expense, balance: income - expense };
  }, [scopedEntries]);

  const shown = useMemo(() => {
    if (typeFilter === 'all') return scopedEntries;
    return scopedEntries.filter((c) => c.type === typeFilter);
  }, [scopedEntries, typeFilter]);

  const shiftPeriod = (delta: number) => {
    if (period === 'week') {
      const d = new Date(`${anchorDate}T00:00:00`);
      d.setDate(d.getDate() + delta * 7);
      setAnchorDate(d.toISOString().slice(0, 10));
    } else {
      setMonthYear((prev) => {
        const d = new Date(prev.year, prev.month + delta, 1);
        return { year: d.getFullYear(), month: d.getMonth() };
      });
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount || 0);
    if (amt <= 0 || !title.trim()) return;
    addCashbookEntry({
      siteId: siteId || 'site_sector18_plant',
      type: entryType,
      amount: amt,
      title: title.trim(),
      date: entryDate,
      source: 'manual',
    });
    setAmount('');
    setTitle('');
    setShowAdd(false);
    setVersion((v) => v + 1);
  };

  const handleExport = () => {
    downloadCsv(
      `svr-cashbook-${period}-${period === 'month' ? monthPrefix : weekDates[0]}.csv`,
      ['Date', 'Title', 'Type', 'Amount', 'Source', 'Worker'],
      shown.map((c) => [c.date, c.title, c.type, c.amount, c.source, c.workerName || ''])
    );
  };

  return (
    <div className="space-y-4 pb-16">
      {/* Dark Cashbook Header (Exact Superlabor Page 9!) */}
      <div className="bg-[#080D1A] text-white rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold tracking-tight">
            {lang === 'hi' ? 'कैशबुक (Cashbook)' : 'Cashbook'}
          </h2>
          <span className="text-[11px] text-slate-300 truncate max-w-[160px]">{siteName}</span>
        </div>
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="bg-white/10 rounded-xl py-3 px-2">
            <p className="text-base sm:text-lg font-extrabold text-emerald-400 tabular-nums">
              {compactINR(totals.income)}
            </p>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {lang === 'hi' ? 'आमदनी' : 'Income'}
            </p>
          </div>
          <div className="bg-white/10 rounded-xl py-3 px-2">
            <p className="text-base sm:text-lg font-extrabold text-rose-400 tabular-nums">
              {compactINR(totals.expense)}
            </p>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {lang === 'hi' ? 'खर्च' : 'Expense'}
            </p>
          </div>
          <div className="bg-white/10 rounded-xl py-3 px-2">
            <p className="text-base sm:text-lg font-extrabold text-white tabular-nums">
              {compactINR(totals.balance)}
            </p>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {lang === 'hi' ? 'बैलेंस' : 'Balance'}
            </p>
          </div>
        </div>
      </div>

      {/* Week / Month Toggle */}
      <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl">
        {(['week', 'month'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`min-h-[42px] rounded-xl text-sm font-semibold cursor-pointer ${
              period === p ? 'bg-[#080D1A] text-white' : 'text-slate-600'
            }`}
          >
            {p === 'week' ? (lang === 'hi' ? 'सप्ताह' : 'Week') : lang === 'hi' ? 'महीना' : 'Month'}
          </button>
        ))}
      </div>

      {/* Period Range Nav */}
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => shiftPeriod(-1)}
          className="w-9 h-9 rounded-xl border border-slate-200 bg-white flex items-center justify-center cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs sm:text-sm font-bold text-slate-900 text-center">{periodLabel}</span>
        <button
          type="button"
          onClick={() => shiftPeriod(1)}
          className="w-9 h-9 rounded-xl border border-slate-200 bg-white flex items-center justify-center cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Filter Chips + Report */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          {(['all', 'income', 'expense'] as const).map((tk) => (
            <button
              key={tk}
              type="button"
              onClick={() => setTypeFilter(tk)}
              className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold cursor-pointer ${
                typeFilter === tk
                  ? 'bg-[#080D1A] text-white'
                  : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {tk === 'all'
                ? lang === 'hi' ? 'सभी' : 'All'
                : tk === 'income'
                  ? lang === 'hi' ? 'आमदनी' : 'Income'
                  : lang === 'hi' ? 'खर्च' : 'Expense'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 hover:underline cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          <span>{lang === 'hi' ? 'रिपोर्ट' : 'Report'}</span>
        </button>
      </div>

      {/* Transactions List */}
      {shown.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">
            {lang === 'hi' ? 'अभी कोई लेनदेन दर्ज नहीं है' : 'No cashbook entries yet'}
          </p>
          <p className="text-xs text-slate-500">
            {lang === 'hi'
              ? 'वेतन भुगतान और एडवांस यहाँ ऑटोमैटिक जुड़ जाते हैं, या + दबाकर मैन्युअल एंट्री जोड़ें।'
              : 'Salary payouts and advances appear automatically, or tap + to add an entry.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {shown.map((c) => (
            <div key={c.id} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    c.type === 'income' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                  }`}
                >
                  {c.type === 'income' ? (
                    <ArrowDownLeft className="w-4 h-4" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{c.title}</p>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">{c.date}</p>
                </div>
              </div>
              <div className="text-right shrink-0 flex items-center gap-2">
                <div>
                  <p
                    className={`text-sm font-extrabold tabular-nums ${
                      c.type === 'income' ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {c.type === 'income' ? '+' : '-'}{formatINR(c.amount)}
                  </p>
                  {c.source !== 'manual' ? (
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                      Auto
                    </span>
                  ) : null}
                </div>
                {c.source === 'manual' ? (
                  <button
                    type="button"
                    onClick={() => {
                      deleteCashbookEntry(c.id);
                      setVersion((v) => v + 1);
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Floating + Button */}
      <button
        type="button"
        onClick={() => setShowAdd(true)}
        className="fixed bottom-20 right-5 lg:bottom-8 lg:right-8 w-14 h-14 rounded-2xl bg-[#080D1A] hover:bg-[#141E38] text-white shadow-xl flex items-center justify-center z-30 cursor-pointer"
        aria-label="Add cashbook entry"
      >
        <Plus className="w-6 h-6" />
      </button>

      <BottomSheet
        open={showAdd}
        title={lang === 'hi' ? 'नई कैशबुक एंट्री' : 'Add Cashbook Entry'}
        onClose={() => setShowAdd(false)}
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setEntryType('expense')}
              className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                entryType === 'expense' ? 'bg-rose-600 text-white' : 'text-slate-700'
              }`}
            >
              {lang === 'hi' ? 'खर्च (Expense)' : 'Expense'}
            </button>
            <button
              type="button"
              onClick={() => setEntryType('income')}
              className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                entryType === 'income' ? 'bg-emerald-700 text-white' : 'text-slate-700'
              }`}
            >
              {lang === 'hi' ? 'आमदनी (Income)' : 'Income'}
            </button>
          </div>
          <input
            type="number"
            min={1}
            required
            placeholder={lang === 'hi' ? 'राशि (₹)' : 'Amount (₹)'}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold tabular-nums"
          />
          <input
            type="text"
            required
            placeholder={lang === 'hi' ? 'विवरण (जैसे: सीमेंट, डीजल, साइट कैश)' : 'Title (e.g., Site Petty Cash, Diesel)'}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm"
          />
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono"
          />
          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-[#080D1A] text-white text-sm font-bold cursor-pointer"
          >
            {lang === 'hi' ? 'एंट्री सेव करें' : 'Save Entry'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
