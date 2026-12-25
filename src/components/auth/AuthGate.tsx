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
    <div className="flex min-h-screen bg-slate-100">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden w-[44%] flex-col justify-between bg-[#0f1e36] p-10 text-white lg:flex">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/20">
              <Warehouse className="h-5 w-5 text-sky-300" />
            </div>
            <div>
              <div className="text-lg font-semibold tracking-tight">{t('app', 'brand')}</div>
              <div className="text-xs text-slate-300">{t('app', 'tagline')}</div>
            </div>
          </div>

          <div className="mt-14 max-w-md space-y-5">
            <h1 className="text-2xl font-semibold leading-snug text-white">
              {t('auth', 'portalTitle')}
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              {t('app', 'thirdPartyNotice')}. Built for multi-warehouse custody tracking, container inward/outward billing, party ledgers, and multi-tenant SaaS operations.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-4 text-xs text-slate-200">
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="font-semibold text-white">Tenant Isolation</div>
                <div className="mt-1 text-[11px] text-slate-300">Strict per-company records, backups & RLS-ready schema</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="font-semibold text-white">Bilingual LTR / RTL</div>
                <div className="mt-1 text-[11px] text-slate-300">Instant English & Urdu interface without altering data</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="font-semibold text-white">3PL Accounting Safe</div>
                <div className="mt-1 text-[11px] text-slate-300">Zero double-counting between billed charges & receipts</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="font-semibold text-white">Page Lock Security</div>
                <div className="mt-1 text-[11px] text-slate-300">SHA-256 salted password protection per module</div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Supabase & Vercel Ready Architecture • v1.0</span>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-1 flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:hidden">
            <Warehouse className="h-5 w-5 text-[#0f1e36]" />
            <span className="font-semibold text-slate-900">{t('app', 'brand')}</span>
          </div>
          <div className="ms-auto flex items-center gap-2">
            <Globe className="h-4 w-4 text-slate-500" />
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                language === 'en' ? 'bg-[#0f1e36] text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ur')}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                language === 'ur' ? 'bg-[#0f1e36] text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              اردو
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
          {mode === 'login' ? (
            <>
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-900">{t('app', 'login')}</h2>
                <p className="mt-1 text-xs text-slate-500">{t('auth', 'portalTitle')}</p>
              </div>

              {error && (
                <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t('auth', 'usernameOrEmail')}
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Username or email"
                    className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-[#0f1e36]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'password')}</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-[#0f1e36]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#0f1e36] text-xs font-semibold text-white hover:bg-[#172d4f] disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {t('auth', 'signInBtn')}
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

        <div className="text-center text-[11px] text-slate-400">
          {t('app', 'brand')} • {t('app', 'tagline')}
        </div>
      </div>
    </div>
  );
};
