import { useState } from 'react';
import {
  Clock,
  Eye,
  EyeOff,
  FileCheck,
  Globe,
  HardHat,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { SITE_HERO_BANNER_URL } from '../lib/firebase';
import { APP_TEXT } from '../lib/i18n';
import type { AppFlavor, Lang } from '../types';
import { ImageWithFallback, LanguageSwitcher } from './ui/Primitives';

export interface LoginScreenProps {
  lang: Lang;
  flavor?: AppFlavor;
  onToggleLang: () => void;
  onSelectLang?: (next: Lang) => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (fullName: string, email: string, password: string) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
}

type AuthMode = 'signin' | 'signup' | 'reset';

function mapAuthError(e: unknown, lang: Lang): string {
  const code =
    typeof e === 'object' && e !== null && 'code' in e
      ? String((e as { code?: unknown }).code || '')
      : '';
  const raw = e instanceof Error ? e.message : '';
  const check = `${code} ${raw}`;

  if (check.includes('auth/operation-not-allowed')) {
    return lang === 'hi'
      ? 'Email/Password लॉगिन अभी Firebase Console में चालू नहीं है। कृपया Firebase Console → Authentication → Sign-in method में Email/Password चालू करें।'
      : 'Email/Password sign-in is not enabled yet in Firebase Console. Enable Email/Password under Authentication → Sign-in method.';
  }
  if (check.includes('auth/unauthorized-domain')) {
    return lang === 'hi'
      ? 'यह ऐप डोमेन (localhost) Firebase Authorized Domains में अभी जुड़ा नहीं है। कृपया Firebase Console → Authentication → Settings → Authorized domains में "localhost" जोड़ें।'
      : 'This app domain (localhost) is not yet listed in Firebase Authorized Domains. Add "localhost" under Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (check.includes('auth/email-already-in-use')) {
    return lang === 'hi'
      ? 'इस ईमेल से पहले से खाता बना है। कृपया "लॉगिन" चुनें।'
      : 'An account already exists with this email. Please switch to Sign In.';
  }
  if (
    check.includes('auth/invalid-credential') ||
    check.includes('auth/wrong-password') ||
    check.includes('auth/user-not-found')
  ) {
    return lang === 'hi'
      ? 'ईमेल या पासवर्ड गलत है। कृपया दोबारा जांचें या नया खाता बनाएं।'
      : 'Incorrect email or password. Please check your details or create a new account.';
  }
  if (check.includes('auth/weak-password')) {
    return lang === 'hi'
      ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
      : 'Password must be at least 6 characters long.';
  }
  if (check.includes('auth/invalid-email')) {
    return lang === 'hi'
      ? 'कृपया सही ईमेल पता दर्ज करें।'
      : 'Please enter a valid email address.';
  }
  if (check.includes('auth/too-many-requests')) {
    return lang === 'hi'
      ? 'बहुत अधिक बार प्रयास किया गया। कृपया कुछ मिनट बाद कोशिश करें।'
      : 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (check.includes('auth/popup-blocked')) {
    return lang === 'hi'
      ? 'Google लॉगिन पॉपअप ब्लॉक हो गया। कृपया ईमेल/पासवर्ड से लॉगिन करें।'
      : 'Google sign-in popup was blocked. Please use Email & Password instead.';
  }
  if (check.includes('auth/popup-closed-by-user')) {
    return lang === 'hi'
      ? 'लॉगिन पूरा होने से पहले विंडो बंद हो गई। कृपया दोबारा कोशिश करें।'
      : 'Sign-in window was closed before completing. Please try again.';
  }
  return raw || (lang === 'hi' ? 'लॉगिन विफल रहा। कृपया दोबारा कोशिश करें।' : 'Sign-in failed. Please try again.');
}

export function LoginScreen({
  lang,
  flavor = 'labour',
  onToggleLang,
  onSelectLang,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
}: LoginScreenProps) {
  const chooseLang = (next: Lang) => {
    if (onSelectLang) onSelectLang(next);
    else if (next !== lang) onToggleLang();
  };
  const isSupervisorApp = flavor === 'supervisor';
  const isAdminApp = flavor === 'admin';
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const t = APP_TEXT[lang];
  const brandLabel = isAdminApp ? t.adminBrand : isSupervisorApp ? t.supervisorBrand : t.brand;
  const subBrandLabel = isAdminApp
    ? t.adminSubtitle
    : isSupervisorApp
      ? t.supervisorSubtitle
      : t.appTitle;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErr('');
    setInfo('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErr(lang === 'hi' ? 'कृपया सही ईमेल पता दर्ज करें।' : 'Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await onPasswordReset(cleanEmail);
        setInfo(
          lang === 'hi'
            ? 'पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है। इनबॉक्स या स्पैम फ़ोल्डर देखें।'
            : 'Password reset link sent to your email. Please check your inbox or spam folder.'
        );
      } catch (ex) {
        setErr(mapAuthError(ex, lang));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'signup' && fullName.trim().length < 2) {
      setErr(lang === 'hi' ? 'कृपया अपना पूरा नाम लिखें।' : 'Please enter your full name.');
      return;
    }

    if (password.length < 6) {
      setErr(
        lang === 'hi'
          ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
          : 'Password must be at least 6 characters long.'
      );
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        await onEmailSignUp(fullName.trim(), cleanEmail, password);
      } else {
        await onEmailSignIn(cleanEmail, password);
      }
    } catch (ex) {
      setErr(mapAuthError(ex, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (ex) {
      setErr(mapAuthError(ex, lang));
    } finally {
      setBusy(false);
    }
  };

  const highlights = isSupervisorApp
    ? [
        {
          icon: Clock,
          label: lang === 'hi' ? 'हाजिरी व ओवरटाइम पंच (लाइव सिंक)' : 'Daily attendance & OT punch (live sync)',
        },
        {
          icon: Wallet,
          label: lang === 'hi' ? 'एडवांस, तत्काल पैसे व सैलरी स्लिप' : 'Advance, urgent money & salary slips',
        },
        {
          icon: HardHat,
          label: lang === 'hi' ? 'सेफ्टी PPE व 4-अंकीय OTP जारी करें' : 'Issue safety PPE & 4-digit pickup OTP',
        },
        {
          icon: ShieldCheck,
          label: lang === 'hi' ? '1-of-10 छुट्टी व साइट रोस्टर नियंत्रण' : '1-of-10 team leave & crew roster',
        },
      ]
    : [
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
            {brandLabel}
          </span>
          <LanguageSwitcher lang={lang} onSelectLang={chooseLang} />
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-4 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 relative rounded-3xl overflow-hidden min-h-[240px] sm:min-h-[380px] lg:min-h-[540px] bg-[#0F1B2D]">
            <ImageWithFallback
              src={SITE_HERO_BANNER_URL}
              alt="SVR Engineering industrial construction site"
              className="w-full h-full object-cover absolute inset-0"
              fallbackTitle="SVR Engineering"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1320]/95 via-[#0A1320]/55 to-[#0A1320]/15" />
            <div className="relative h-full p-6 sm:p-10 flex flex-col justify-end text-white">
              <p className="text-sm font-medium text-amber-300 mb-2">
                {brandLabel} · {subBrandLabel}
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-balance leading-[1.12] max-w-xl">
                {isAdminApp
                  ? t.adminSignInTitle
                  : isSupervisorApp
                    ? t.supervisorSignInTitle
                    : t.signInTitle}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 mt-3 max-w-lg leading-relaxed">
                {isAdminApp
                  ? t.adminSignInSubtitle
                  : isSupervisorApp
                    ? t.supervisorSignInSubtitle
                    : t.signInSubtitle}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-4">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {isAdminApp
                    ? lang === 'hi'
                      ? 'अधिकृत एडमिन कंट्रोल · पूर्ण एक्सेस'
                      : 'Authorized Admin Control · Full Access'
                    : isSupervisorApp
                      ? lang === 'hi'
                        ? 'सुपरवाइजर व एडमिन पोर्टल · साइट सिंक'
                        : 'Supervisor & Admin Portal · Site Sync'
                      : lang === 'hi'
                        ? 'सुरक्षित कर्मचारी लॉगिन · निजी डेटा'
                        : 'Private Worker Account · Secure Access'}
                </span>
              </div>

              <h2 className="text-2xl font-semibold text-slate-900 tracking-tight mb-4">
                {mode === 'signup'
                  ? lang === 'hi'
                    ? 'नया खाता बनाएं'
                    : isSupervisorApp
                      ? 'Create supervisor account'
                      : 'Create worker account'
                  : mode === 'reset'
                    ? lang === 'hi'
                      ? 'पासवर्ड रीसेट करें'
                      : 'Reset password'
                    : lang === 'hi'
                      ? 'अपने खाते में प्रवेश करें'
                      : 'Sign in to your account'}
              </h2>

              {mode !== 'reset' ? (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl mb-5">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      mode === 'signin'
                        ? 'bg-white text-[#0F1B2D] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lang === 'hi' ? 'लॉगिन' : 'Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-white text-[#0F1B2D] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lang === 'hi' ? 'नया खाता' : 'Sign Up'}
                  </button>
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'signup' ? (
                  <div>
                    <label
                      htmlFor="login-fullname"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {lang === 'hi' ? 'पूरा नाम' : 'Full Name'}
                    </label>
                    <input
                      id="login-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      placeholder={lang === 'hi' ? 'जैसे: राजेश कुमार' : 'e.g. Rajesh Kumar'}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0F1B2D] outline-none text-sm text-slate-900"
                      required
                    />
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {lang === 'hi' ? 'ईमेल पता' : 'Email Address'}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    inputMode="email"
                    placeholder="name@example.com"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0F1B2D] outline-none text-sm text-slate-900"
                    required
                  />
                </div>

                {mode !== 'reset' ? (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {lang === 'hi' ? 'पासवर्ड' : 'Password'}
                      </label>
                      {mode === 'signin' ? (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
                        >
                          {lang === 'hi' ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                        </button>
                      ) : null}
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        placeholder={lang === 'hi' ? 'कम से कम 6 अक्षर' : 'Min 6 characters'}
                        className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0F1B2D] outline-none text-sm text-slate-900"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-12 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-all disabled:opacity-60 cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-amber-400" />
                  <span>
                    {busy
                      ? t.signingIn
                      : mode === 'signup'
                        ? lang === 'hi'
                          ? 'खाता बनाएं'
                          : 'Create Account'
                        : mode === 'reset'
                          ? lang === 'hi'
                            ? 'रीसेट लिंक भेजें'
                            : 'Send Reset Link'
                          : lang === 'hi'
                            ? 'ईमेल से लॉगिन करें'
                            : 'Sign in with Email'}
                  </span>
                </button>

                {mode === 'reset' ? (
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="w-full min-h-[40px] text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {lang === 'hi' ? 'लॉगिन पर वापस जाएं' : 'Back to Sign In'}
                  </button>
                ) : null}
              </form>

              {err ? (
                <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  {err}
                </p>
              ) : null}

              {info ? (
                <p className="mt-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  {info}
                </p>
              ) : null}

              <div className="flex items-center gap-3 my-4">
                <div className="h-px bg-slate-200 flex-1" />
                <span className="text-xs font-medium text-slate-400">
                  {lang === 'hi' ? 'या' : 'OR'}
                </span>
                <div className="h-px bg-slate-200 flex-1" />
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={busy}
                className="w-full h-11 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <FileCheck className="w-4 h-4 text-amber-600" />
                <span>{t.signInButton}</span>
              </button>
            </div>

            <div className="hidden sm:block mt-6 pt-5 border-t border-slate-100">
              <ul className="grid grid-cols-2 gap-3">
                {highlights.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.label} className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#0F1B2D] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs text-slate-600 leading-snug">{item.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function VerifyEmailScreen({
  lang,
  flavor = 'labour',
  email,
  onToggleLang,
  onSelectLang,
  onCheckVerified,
  onResend,
  onLogout,
}: {
  lang: Lang;
  flavor?: AppFlavor;
  email: string;
  onToggleLang: () => void;
  onSelectLang?: (next: Lang) => void;
  onCheckVerified: () => Promise<boolean>;
  onResend: () => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const chooseLang = (next: Lang) => {
    if (onSelectLang) onSelectLang(next);
    else if (next !== lang) onToggleLang();
  };
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const t = APP_TEXT[lang];
  const brandLabel =
    flavor === 'admin' ? t.adminBrand : flavor === 'supervisor' ? t.supervisorBrand : t.brand;

  const handleCheck = async () => {
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const ok = await onCheckVerified();
      if (!ok) {
        setErr(
          lang === 'hi'
            ? 'ईमेल अभी सत्यापित (verify) नहीं हुआ है। कृपया ईमेल में आए लिंक को खोलकर दोबारा कोशिश करें।'
            : 'Your email is not verified yet. Please open the verification link in your email and try again.'
        );
      }
    } catch (ex) {
      setErr(mapAuthError(ex, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      await onResend();
      setMsg(
        lang === 'hi'
          ? 'सत्यापन लिंक दोबारा भेज दिया गया है। इनबॉक्स और स्पैम फ़ोल्डर देखें।'
          : 'Verification email sent again. Please check your inbox and spam folder.'
      );
    } catch (ex) {
      setErr(mapAuthError(ex, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col pb-safe">
      <header className="w-full pt-safe bg-[#F6F7F9]">
        <div className="w-full max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-[#0F1B2D]">{brandLabel}</span>
          <LanguageSwitcher lang={lang} onSelectLang={chooseLang} />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-4">
            <Mail className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {lang === 'hi' ? 'अपना ईमेल सत्यापित करें' : 'Verify your email'}
          </h1>
          <p className="text-sm text-slate-600 mt-3 leading-relaxed">
            {lang === 'hi'
              ? `सुरक्षा के लिए हमने ${email} पर एक सत्यापन लिंक भेजा है। लिंक पर क्लिक करने के बाद नीचे वाला बटन दबाएं।`
              : `For account security, we sent a verification link to ${email}. Open the link in your inbox, then tap the button below.`}
          </p>

          <button
            type="button"
            onClick={handleCheck}
            disabled={busy}
            className="mt-6 w-full h-12 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            <span>
              {lang === 'hi' ? 'मैंने Verify कर लिया — आगे बढ़ें' : "I've Verified — Continue"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={busy}
            className="mt-3 w-full h-11 rounded-xl border border-slate-300 text-slate-800 text-sm font-medium hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            {lang === 'hi' ? 'लिंक दोबारा भेजें' : 'Resend Verification Email'}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="mt-3 w-full min-h-[40px] text-sm font-medium text-slate-500 hover:text-red-700 cursor-pointer"
          >
            {lang === 'hi' ? 'दूसरे खाते से लॉगिन करें' : 'Sign out / Use another account'}
          </button>

          {err ? (
            <p className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-left">
              {err}
            </p>
          ) : null}
          {msg ? (
            <p className="mt-4 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-left">
              {msg}
            </p>
          ) : null}
        </div>
      </main>
    </div>
  );
}
