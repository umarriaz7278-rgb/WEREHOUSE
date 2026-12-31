import React, { useEffect, useState } from 'react';
import { Building2, Globe, KeyRound, ShieldCheck, Ticket, Warehouse } from 'lucide-react';
import { useWms } from '../../context/WmsContext';
import { registerCompanyViaInvitation } from '../../services/wmsStore';
import { isCloudMode } from '../../services/supabaseClient';

export const AuthGate: React.FC = () => {
  const { db, signIn, signInDirectUser, language, setLanguage, t, notify } = useWms();
  const [mode, setMode] = useState<'login' | 'invite'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Invitation onboarding state
  const [token, setToken] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  useEffect(() => {
    if (isCloudMode()) return;
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('invite') || params.get('token');
    if (urlToken) {
      setToken(urlToken);
      setMode('invite');
      const found = db.invitationLinks.find((i) => i.token === urlToken);
      if (found) {
        if (found.companyNameHint) setCompanyName(found.companyNameHint);
        if (found.customerEmail) setEmail(found.customerEmail);
        if (found.customerPhone) setPhone(found.customerPhone);
      }
    }
  }, [db.invitationLinks]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const res = await signIn(identifier, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? t('auth', 'invalidCredentials'));
    }
  };

  const handleRegisterInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { db: nextDb, user, company } = await registerCompanyViaInvitation(db, token, {
        companyName,
        city,
        country,
        phone,
        email,
        adminFullName,
        adminUsername,
        adminPassword,
      });
      notify('success', `Company ${company.name} registered successfully!`);
      window.history.replaceState({}, '', window.location.pathname);
      signInDirectUser(user, nextDb);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  const matchedInvite = token ? db.invitationLinks.find((i) => i.token === token.trim()) : undefined;

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-[#0a1424]">
      {/* Full-screen Warehouse Background Image + Shadow Overlay */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat scale-[1.02]"
        style={{ backgroundImage: "url('/warehouse-login-bg.jpg')" }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#071120]/85 via-[#0f213d]/75 to-[#060d18]/90" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.12)_0%,transparent_65%)]" />

      {/* Top Bar: Minimal Brand Mark + Language Toggle */}
      <div className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-2.5 text-white">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/25 backdrop-blur-md">
            <Warehouse className="h-5 w-5 text-sky-300" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-wide text-white">STUNWEB TECH</div>
            <div className="text-[10px] font-medium tracking-wider text-sky-200/80 uppercase">Warehouse Software</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 p-1 backdrop-blur-md">
          <Globe className="ms-2 h-3.5 w-3.5 text-sky-200" />
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              language === 'en' ? 'bg-white text-[#0f1e36] shadow-sm' : 'text-white/85 hover:text-white'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage('ur')}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              language === 'ur' ? 'bg-white text-[#0f1e36] shadow-sm' : 'text-white/85 hover:text-white'
            }`}
          >
            اردو
          </button>
        </div>
      </div>

      {/* Centered Welcome Headline + Premium Glass Login Card */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
        <div className="mb-6 max-w-xl text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-sky-300/30 bg-sky-400/10 px-3.5 py-1 text-[11px] font-medium tracking-wide text-sky-200 backdrop-blur-md">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
            <span>{language === 'ur' ? 'محفوظ کلاؤڈ پورٹل' : 'Secure Cloud Portal'}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow-md sm:text-4xl">
            {language === 'ur' ? 'اسٹن ویب ٹیک ویئر ہاؤس سافٹ ویئر میں خوش آمدید' : 'Welcome to Stunweb Tech'}
          </h1>
          <p className="mt-2 text-sm font-medium tracking-wide text-sky-200/90 sm:text-base">
            {language === 'ur' ? 'جدید ویئر ہاؤس مینجمنٹ سسٹم' : 'Warehouse Management Software'}
          </p>
        </div>

        <div className="w-full max-w-md rounded-2xl border border-white/25 bg-white/95 p-7 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:p-8">
          {mode === 'login' ? (
            <>
              <div className="mb-6 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f1e36] to-[#1e40af] text-white shadow-lg shadow-blue-950/30">
                  <Warehouse className="h-6 w-6 text-sky-200" />
                </div>
                <h2 className="text-xl font-bold text-slate-900">{t('app', 'login')}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {language === 'ur'
                    ? 'جاری رکھنے کے لیے اپنا یوزر نیم اور پاسورڈ درج کریں'
                    : 'Enter your username and password to continue'}
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {t('auth', 'usernameOrEmail')}
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={language === 'ur' ? 'یوزر نیم درج کریں' : 'Enter your username'}
                    className="h-10.5 w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3.5 text-sm text-slate-900 outline-none transition focus:border-[#1e3a5f] focus:bg-white focus:ring-2 focus:ring-sky-200/70"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('auth', 'password')}</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10.5 w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3.5 text-sm text-slate-900 outline-none transition focus:border-[#1e3a5f] focus:bg-white focus:ring-2 focus:ring-sky-200/70"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="mt-2 flex h-10.5 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#0f1e36] via-[#1b3a63] to-[#0f1e36] text-xs font-semibold tracking-wide text-white shadow-lg shadow-slate-900/25 transition hover:brightness-110 disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4 text-sky-300" />
                  {busy ? (language === 'ur' ? 'لاگ ان ہو رہا ہے...' : 'Signing in...') : t('auth', 'signInBtn')}
                </button>
              </form>

              {!isCloudMode() && <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="mb-2 text-[11px] font-medium text-slate-500">{t('auth', 'quickAccessTitle')}</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('admin');
                      setPassword('Admin@1234');
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Building2 className="h-3.5 w-3.5 text-[#0f1e36]" />
                    {t('auth', 'companyPortal')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('superadmin');
                      setPassword('Admin@1234');
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                    {t('auth', 'superAdminPortal')}
                  </button>
                </div>
              </div>}

              {!isCloudMode() && <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('invite');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1e3a5f] hover:underline"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  {t('auth', 'openInvite')}
                </button>
              </div>}
            </>
          ) : (
            <>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{t('auth', 'inviteTitle')}</h2>
                  <p className="text-xs text-slate-500">Create your isolated company tenant</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  {t('app', 'login')}
                </button>
              </div>

              {error && (
                <div className="mb-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleRegisterInvite} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'inviteToken')}</label>
                  <input
                    type="text"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Paste invitation token"
                    className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono text-xs outline-none focus:border-[#0f1e36]"
                  />
                  {matchedInvite && (
                    <p className="mt-1 text-[11px] text-emerald-700">
                      Valid plan: {matchedInvite.planName.toUpperCase()} ({matchedInvite.planDays} days)
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyName')}</label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyCity')}</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyCountry')}</label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyPhone')}</label>
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyEmail')}</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'adminFullName')}</label>
                    <input
                      type="text"
                      required
                      value={adminFullName}
                      onChange={(e) => setAdminFullName(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'adminUsername')}</label>
                    <input
                      type="text"
                      required
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'adminPassword')}</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="mt-2 h-9 w-full rounded-md bg-[#0f1e36] text-xs font-semibold text-white hover:bg-[#172d4f] disabled:opacity-60"
                >
                  {t('auth', 'completeRegistration')}
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Clean Brand Footer */}
      <div className="relative z-10 px-6 pb-5 text-center text-[11px] font-medium tracking-wide text-slate-300/80">
        Powered by <span className="font-semibold text-white">Stunweb Tech</span> • Warehouse Management Software
      </div>
    </div>
  );
};
