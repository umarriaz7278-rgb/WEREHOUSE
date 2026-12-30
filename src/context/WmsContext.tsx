import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { getDictionary } from '../i18n/translations';
import {
  appendActivity,
  authenticateUser,
  createEmptyDatabase,
  getCompanySubscriptionStatus,
  initializeDatabase,
  saveDatabase,
  verifyPageSecurityPassword,
} from '../services/wmsStore';
import type {
  Company,
  Language,
  ModuleKey,
  SaaSUser,
  Subscription,
  UserPermissions,
  WMSDatabase,
} from '../types/wms';
import { DEFAULT_ADMIN_PERMISSIONS } from '../services/defaults';
import { isCloudMode } from '../services/supabaseClient';
import {
  fetchCompanySubscriptionSnapshot,
  loadAuthenticatedWorkspace,
  saveAuthenticatedWorkspace,
  saveSuperAdminWorkspace,
  signInToSupabase,
  signOutFromSupabase,
} from '../services/supabaseWmsStore';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

export interface SubscriptionBlockState {
  isBlocked: boolean;
  reason?: string;
  company?: Company;
  subscription?: Subscription;
}

interface WmsContextValue {
  ready: boolean;
  db: WMSDatabase;
  setDb: (next: WMSDatabase) => void;
  updateDb: (updater: (prev: WMSDatabase) => WMSDatabase) => void;
  currentUser: SaaSUser | null;
  activeCompany: Company | undefined;
  subscriptionBlock: SubscriptionBlockState;
  refreshSubscriptionStatus: () => Promise<void>;
  setImpersonatedCompanyId: (companyId: string | null) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (section: string, key: string) => string;
  signIn: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signInDirectUser: (user: SaaSUser, nextDb: WMSDatabase) => void;
  signOut: () => void;
  hasPermission: (perm: keyof UserPermissions) => boolean;
  isModuleLocked: (moduleKey: ModuleKey) => boolean;
  unlockModule: (moduleKey: ModuleKey, password: string) => Promise<boolean>;
  notify: (type: ToastMessage['type'], text: string) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  confirmAction: (opts: ConfirmOptions) => void;
  confirmState: ConfirmOptions | null;
  closeConfirm: () => void;
}

const WmsContext = createContext<WmsContextValue | null>(null);

const SESSION_KEY = 'vault_wms_session_user_id';
const LANG_KEY = 'vault_wms_language';

export const WmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [db, setDbState] = useState<WMSDatabase>(createEmptyDatabase);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() =>
    isCloudMode() ? null : localStorage.getItem(SESSION_KEY)
  );
  const [impersonatedCompanyId, setImpersonatedCompanyId] = useState<string | null>(null);
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'ur' ? 'ur' : 'en';
  });
  const [unlockedModules, setUnlockedModules] = useState<Set<ModuleKey>>(new Set());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);

  useEffect(() => {
    let cancelled = false;
    const initialize = async () => {
      try {
        if (isCloudMode()) {
          const loaded = await loadAuthenticatedWorkspace();
          if (cancelled) return;
          if (loaded) {
            setDbState(loaded.database);
            setCurrentUserId(loaded.user.id);
          } else {
            setDbState(createEmptyDatabase());
          }
        } else {
          setDbState(await initializeDatabase());
        }
      } catch (error) {
        console.error('Failed to initialize the WMS workspace.', error);
        if (!cancelled) setDbState(createEmptyDatabase());
      } finally {
        if (!cancelled) setReady(true);
      }
    };
    void initialize();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
    localStorage.setItem(LANG_KEY, language);
  }, [language]);

  const currentUser = useMemo(() => {
    if (!currentUserId) return null;
    return db.users.find((u) => u.id === currentUserId && u.isActive) ?? null;
  }, [db.users, currentUserId]);

  const activeCompany = useMemo(() => {
    if (!currentUser) return db.companies[0];
    if (currentUser.role === 'super_admin') {
      const targetId = impersonatedCompanyId ?? db.companies[0]?.id;
      return db.companies.find((c) => c.id === targetId);
    }
    return db.companies.find((c) => c.id === currentUser.companyId);
  }, [currentUser, db.companies, impersonatedCompanyId]);

  const subscriptionBlock = useMemo<SubscriptionBlockState>(() => {
    if (!currentUser || currentUser.role === 'super_admin' || !currentUser.companyId) {
      return { isBlocked: false };
    }
    const status = getCompanySubscriptionStatus(db, currentUser.companyId);
    return {
      isBlocked: !status.isAllowed,
      reason: status.reason,
      company: status.company,
      subscription: status.subscription,
    };
  }, [currentUser, db]);

  const refreshSubscriptionStatus = async () => {
    if (!isCloudMode() || !currentUser || currentUser.role === 'super_admin' || !currentUser.companyId) {
      return;
    }
    const companyId = currentUser.companyId;
    try {
      const snapshot = await fetchCompanySubscriptionSnapshot(companyId);
      setDbState((prev) => {
        const nextCompanies = snapshot.company
          ? prev.companies.some((c) => c.id === companyId)
            ? prev.companies.map((c) => (c.id === companyId ? snapshot.company! : c))
            : [snapshot.company, ...prev.companies]
          : prev.companies;
        const otherSubs = prev.subscriptions.filter((s) => s.companyId !== companyId);
        return {
          ...prev,
          companies: nextCompanies,
          subscriptions: [...snapshot.subscriptions, ...otherSubs],
        };
      });
    } catch (error) {
      console.error('Failed to refresh subscription status.', error);
    }
  };

  useEffect(() => {
    if (!isCloudMode() || !currentUser || currentUser.role === 'super_admin' || !currentUser.companyId) {
      return;
    }
    const interval = window.setInterval(() => {
      void refreshSubscriptionStatus();
    }, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshSubscriptionStatus();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser?.id, currentUser?.companyId, currentUser?.role]);

  const dict = useMemo(() => getDictionary(language), [language]);

  const t = (section: string, key: string): string => {
    return dict[section]?.[key] ?? key;
  };

  const setDb = (next: WMSDatabase) => {
    saveDatabase(next);
    setDbState(next);
    if (isCloudMode() && currentUser) {
      const persist = currentUser.role === 'super_admin'
        ? saveSuperAdminWorkspace(next)
        : saveAuthenticatedWorkspace(next, currentUser);
      void persist.catch((error: unknown) => {
        console.error('Failed to save the WMS workspace to Supabase.', error);
        notify('error', 'Cloud save failed. Please retry before leaving this page.');
      });
    }
  };

  const updateDb = (updater: (prev: WMSDatabase) => WMSDatabase) => {
    setDbState((prev) => {
      const next = updater(prev);
      saveDatabase(next);
      if (isCloudMode() && currentUser) {
        const persist = currentUser.role === 'super_admin'
          ? saveSuperAdminWorkspace(next)
          : saveAuthenticatedWorkspace(next, currentUser);
        void persist.catch((error: unknown) => {
          console.error('Failed to save the WMS workspace to Supabase.', error);
          notify('error', 'Cloud save failed. Please retry before leaving this page.');
        });
      }
      return next;
    });
  };

  const notify = (type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  const signIn = async (identifier: string, password: string): Promise<{ ok: boolean; error?: string }> => {
    if (isCloudMode()) {
      try {
        const loaded = await signInToSupabase(identifier, password);
        setDbState(loaded.database);
        setCurrentUserId(loaded.user.id);
        setUnlockedModules(new Set());
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : t('auth', 'invalidCredentials'),
        };
      }
    }

    const res = await authenticateUser(db, identifier, password);
    if (!res.ok) {
      return { ok: false, error: t('auth', res.errorKey) };
    }
    setDbState(res.db);
    setCurrentUserId(res.user.id);
    localStorage.setItem(SESSION_KEY, res.user.id);
    setUnlockedModules(new Set());
    return { ok: true };
  };

  const signInDirectUser = (user: SaaSUser, nextDb: WMSDatabase) => {
    if (isCloudMode()) return;
    setDbState(nextDb);
    setCurrentUserId(user.id);
    localStorage.setItem(SESSION_KEY, user.id);
    setUnlockedModules(new Set());
  };

  const signOut = () => {
    if (isCloudMode()) {
      void signOutFromSupabase().catch((error: unknown) => {
        console.error('Failed to sign out from Supabase.', error);
      });
      setDbState(createEmptyDatabase());
      setCurrentUserId(null);
      setImpersonatedCompanyId(null);
      setUnlockedModules(new Set());
      return;
    }

    if (currentUser) {
      const next = appendActivity(db, currentUser, 'Auth', 'LOGOUT', `User ${currentUser.username} signed out.`);
      setDb(next);
    }
    setCurrentUserId(null);
    setImpersonatedCompanyId(null);
    setUnlockedModules(new Set());
    localStorage.removeItem(SESSION_KEY);
  };

  const hasPermission = (perm: keyof UserPermissions): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'super_admin' || currentUser.role === 'company_admin') return true;
    return Boolean((currentUser.permissions ?? DEFAULT_ADMIN_PERMISSIONS)[perm]);
  };

  const isModuleLocked = (moduleKey: ModuleKey): boolean => {
    if (!activeCompany) return false;
    if (unlockedModules.has(moduleKey)) return false;
    return db.pageSecurityRules.some(
      (r) => r.companyId === activeCompany.id && r.moduleKey === moduleKey && r.isLocked
    );
  };

  const unlockModule = async (moduleKey: ModuleKey, password: string): Promise<boolean> => {
    if (!activeCompany) return false;
    const valid = await verifyPageSecurityPassword(db, activeCompany.id, moduleKey, password);
    if (valid) {
      setUnlockedModules((prev) => {
        const next = new Set(prev);
        next.add(moduleKey);
        return next;
      });
      if (currentUser) {
        const nextDb = appendActivity(
          db,
          currentUser,
          'Security',
          'UNLOCK_MODULE',
          `Verified page password and unlocked "${moduleKey}"`
        );
        setDb(nextDb);
      }
      return true;
    }
    return false;
  };

  const confirmAction = (opts: ConfirmOptions) => {
    setConfirmState(opts);
  };

  const closeConfirm = () => {
    setConfirmState(null);
  };

  return (
    <WmsContext.Provider
      value={{
        ready,
        db,
        setDb,
        updateDb,
        currentUser,
        activeCompany,
        subscriptionBlock,
        refreshSubscriptionStatus,
        setImpersonatedCompanyId,
        language,
        setLanguage: setLanguageState,
        t,
        signIn,
        signInDirectUser,
        signOut,
        hasPermission,
        isModuleLocked,
        unlockModule,
        notify,
        toasts,
        dismissToast,
        confirmAction,
        confirmState,
        closeConfirm,
      }}
    >
      {children}
    </WmsContext.Provider>
  );
};

export function useWms(): WmsContextValue {
  const ctx = useContext(WmsContext);
  if (!ctx) throw new Error('useWms must be used inside WmsProvider');
  return ctx;
}
