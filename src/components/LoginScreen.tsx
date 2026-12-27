import { useState } from 'react';
import { Globe, HardHat, Lock, ShieldCheck, Wallet, Clock, FileCheck } from 'lucide-react';
import { SITE_HERO_BANNER_URL } from '../lib/firebase';
import { APP_TEXT } from '../lib/i18n';
import type { Lang } from '../types';
import { ImageWithFallback } from './ui/Primitives';

export function LoginScreen({
  lang,
  onToggleLang,
  onSignIn,
}: {
  lang: Lang;
  onToggleLang: () => void;
  onSignIn: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const t = APP_TEXT[lang];

  const handleLogin = async () => {
    setErr('');
    setBusy(true);
    try {
      await onSignIn();
    } catch (e) {
      const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code?: unknown }).code || '') : '';
      const raw = e instanceof Error ? e.message : '';
      if (code === 'auth/unauthorized-domain' || raw.includes('auth/unauthorized-domain')) {
        setErr(
          lang === 'hi'
            ? 'यह ऐप डोमेन (localhost) Firebase Authorized Domains में अभी जुड़ा नहीं है। कृपया Firebase Console → Authentication → Settings → Authorized domains में "localhost" जोड़ें।'
            : 'This app domain (localhost) is not yet listed in Firebase Authorized Domains. Add "localhost" under Firebase Console → Authentication → Settings → Authorized domains.'
        );
      } else if (code === 'auth/popup-blocked' || raw.includes('auth/popup-blocked')) {
        setErr(
          lang === 'hi'
            ? 'लॉगिन पॉपअप ब्लॉक हो गया। कृपया पॉपअप अनुमति दें या दोबारा कोशिश करें।'
            : 'Sign-in popup was blocked. Please allow popups and try again.'
        );
      } else if (code === 'auth/popup-closed-by-user' || raw.includes('auth/popup-closed-by-user')) {
        setErr(
          lang === 'hi'
            ? 'लॉगिन पूरा होने से पहले विंडो बंद हो गई। कृपया दोबारा कोशिश करें।'
            : 'Sign-in window was closed before completing. Please try again.'
        );
      } else {
        setErr(raw || (lang === 'hi' ? 'लॉगिन विफल रहा। कृपया दोबारा कोशिश करें।' : 'Sign-in failed. Please try again.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const highlights = [
    {
      icon: Clock,
      label: lang === 'hi' ? 'हाजिरी व ओवरटाइम विवरण' : 'Daily attendance & OT log',
    },
    {
      icon: Wallet,
      label: lang === 'hi' ? 'सैलरी स्लिप, एडवांस व तत्काल सहायता' : 'Salary slip, advance & urgent money',
    },
    {
      icon: HardHat,
      label: lang === 'hi' ? '24 घंटे में सेफ्टी सामान (OTP पुष्टि)' : '24-hr safety PPE with OTP pickup',
    },
    {
      icon: ShieldCheck,
      label: lang === 'hi' ? 'गोपनीय शिकायत सुरक्षा' : 'Confidential complaint protection',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col pb-safe">
      <header className="w-full pt-safe bg-[#F6F7F9] sticky top-0 z-20">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-[#0F1B2D] whitespace-nowrap shrink-0">
            {t.brand}
          </span>
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-4 h-4 text-slate-600" />
            <span>{t.langLabel}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-4 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 relative rounded-3xl overflow-hidden min-h-[260px] sm:min-h-[380px] lg:min-h-[520px] bg-[#0F1B2D]">
            <ImageWithFallback
              src={SITE_HERO_BANNER_URL}
              alt="SVR Engineering industrial construction site"
              className="w-full h-full object-cover absolute inset-0"
              fallbackTitle="SVR Engineering"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1320]/95 via-[#0A1320]/55 to-[#0A1320]/15" />
            <div className="relative h-full p-6 sm:p-10 flex flex-col justify-end text-white">
              <p className="text-sm font-medium text-amber-300 mb-2">
                {t.brand} · {t.appTitle}
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-balance leading-[1.12] max-w-xl">
                {t.signInTitle}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 mt-4 max-w-lg leading-relaxed">
                {t.signInSubtitle}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-9">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {lang === 'hi'
                    ? 'सुरक्षित कर्मचारी लॉगिन · निजी डेटा'
                    : 'Private Worker Account · Secure Access'}
                </span>
              </div>

              <h2 className="text-2xl font-semibold text-slate-900 tracking-tight mb-6">
                {lang === 'hi' ? 'अपने खाते में प्रवेश करें' : 'Access your worker workspace'}
              </h2>

              <ul className="space-y-4 border-t border-slate-100 pt-5 mb-8">
                {highlights.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.label} className="flex items-center gap-3.5">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#0F1B2D] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-sm text-slate-700 leading-snug">{item.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <button
                type="button"
                onClick={handleLogin}
                disabled={busy}
                className="w-full h-12 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-3 transition-all disabled:opacity-60 cursor-pointer"
              >
                <FileCheck className="w-4 h-4 text-amber-400" />
                <span>{busy ? t.signingIn : t.signInButton}</span>
              </button>

              {err ? (
                <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                  {err}
                </p>
              ) : null}

              <p className="mt-4 text-xs text-slate-500 leading-relaxed">
                {lang === 'hi'
                  ? 'पहली बार लॉगिन करने पर आपकी निजी वर्कर प्रोफाइल सुरक्षित रूप से बन जाती है।'
                  : 'Your private worker profile is initialized securely the first time you sign in.'}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
