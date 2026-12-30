import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, loadTheme, type ThemeMode } from '../../lib/theme';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<ThemeMode>(() => loadTheme());

  const toggle = () => {
    const next: ThemeMode = mode === 'dark' ? 'light' : 'dark';
    setMode(next);
    applyTheme(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={mode === 'dark' ? 'Light mode' : 'Dark mode'}
      className={`inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer shrink-0 ${
        compact ? 'min-h-[36px] min-w-[36px] p-1.5' : 'min-h-[38px] px-2.5 gap-1.5 text-xs font-semibold'
      }`}
    >
      {mode === 'dark' ? (
        <Sun className="w-4 h-4 text-amber-500" />
      ) : (
        <Moon className="w-4 h-4 text-slate-600" />
      )}
      {!compact ? <span>{mode === 'dark' ? 'Light' : 'Dark'}</span> : null}
    </button>
  );
}
