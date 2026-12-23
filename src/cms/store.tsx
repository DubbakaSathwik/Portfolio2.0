'use client';
/**
 * CMS state: owner sign-in, the draft document and its autosave.
 *
 * - Sign-in is Google via Firebase; only accounts whose ID token carries `admin: true` get in.
 * - Every edit updates the draft in memory at once and is saved ~0.8 s later (PUT with the
 *   version it was based on). Invalid content is never sent: the save waits and the problems
 *   are listed until they are fixed. A 409 means another tab or device saved first.
 * - Nothing reaches visitors until Publish.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  GoogleAuthProvider,
  onIdTokenChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { siteContentSchema, type SiteContent } from '@/lib/content/schema';
import { api, CmsApiError, errMsg, setAuthFailHandler } from './api';
import { cmsAuth, configProblem, usingEmulator } from './firebase';

export type AuthState = 'loading' | 'out' | 'denied' | 'code' | 'in';
export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'invalid' | 'error' | 'conflict';
export type Issue = { path: string; message: string };
export type ToastAction = { label: string; run: () => void };
export type ChangeEntry = { where: string; at: string };
type Changes = { draftVersion: number; publishedVersion: number | null; changed: string[] };

type Ctx = {
  auth: AuthState;
  authMsg: string;
  /** the Telegram code was typed: opens the CMS */
  codeDone: () => void;
  user: User | null;
  /** `emulatorEmail`: development only, signs in to the Auth emulator without Google's popup script. */
  signIn: (emulatorEmail?: string) => Promise<void>;
  lock: () => Promise<void>;
  c: SiteContent | null;
  version: number;
  /** the newest version right now (read it AFTER flush(): saving changes it, `version` is a stale copy) */
  getVersion: () => number;
  loadErr: string;
  save: SaveState;
  saveMsg: string;
  issues: Issue[];
  edit: (where: string, fn: (d: SiteContent) => void) => void;
  flush: () => Promise<boolean>;
  reload: () => Promise<void>;
  changed: string[];
  publishedVersion: number | null;
  refreshChanges: () => Promise<void>;
  log: ChangeEntry[];
  clearLog: () => void;
  toast: (m: string, action?: ToastAction) => void;
  toastMsg: string;
  /** an optional button in the toast, e.g. { label: 'Publish', run } */
  toastAction: ToastAction | null;
  unread: number;
  refreshUnread: () => Promise<void>;
};

const C = createContext<Ctx | null>(null);
export const useCms = () => {
  const v = useContext(C);
  if (!v) throw new Error('useCms outside <CmsProvider>');
  return v;
};

const SAVE_DELAY = 800;
const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function CmsProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>(() => (configProblem() ? 'out' : 'loading'));
  const [authMsg, setAuthMsg] = useState(configProblem());
  const [user, setUser] = useState<User | null>(null);
  const [c, setC] = useState<SiteContent | null>(null);
  const [version, setVersion] = useState(0);
  const [loadErr, setLoadErr] = useState('');
  const [save, setSave] = useState<SaveState>('idle');
  const [saveMsg, setSaveMsg] = useState('');
  const [issues, setIssues] = useState<Issue[]>([]);
  const [chg, setChg] = useState<Changes | null>(null);
  const [log, setLog] = useState<ChangeEntry[]>([]);
  const [toastMsg, setToastMsg] = useState('');
  const [toastAction, setToastAction] = useState<ToastAction | null>(null);
  const [unread, setUnread] = useState(0);

  // live values for the async save loop
  const ref = useRef({
    c: null as SiteContent | null,
    version: 0,
    saving: false,
    again: false,
    conflict: false,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // the save loop re-runs itself through this ref (edits made while a save was in flight)
  const rerun = useRef<() => void>(() => {});
  // set by signIn(): the next owner token records the sign-in (activity log + security alert)
  const justSignedIn = useRef(false);
  const toastT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toast = useCallback((m: string, action?: ToastAction) => {
    clearTimeout(toastT.current);
    setToastMsg(m);
    setToastAction(action ?? null);
    toastT.current = setTimeout(
      () => {
        setToastMsg('');
        setToastAction(null);
      },
      action ? 6000 : 2600,
    );
  }, []);

  const refreshChanges = useCallback(async () => {
    try {
      setChg(await api<Changes>('content/changes'));
    } catch {
      /* the badge simply keeps its last value */
    }
  }, []);

  const refreshUnread = useCallback(async () => {
    try {
      setUnread((await api<{ unread: number }>('messages?limit=1')).unread);
    } catch {
      /* badge keeps its last value */
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      const d = await api<{ data: SiteContent; version: number }>('content/draft');
      ref.current.c = d.data;
      ref.current.version = d.version;
      ref.current.conflict = false;
      setC(d.data);
      setVersion(d.version);
      setSave('idle');
      setSaveMsg('');
      setIssues([]);
      setLoadErr('');
      await Promise.all([refreshChanges(), refreshUnread()]);
    } catch (e) {
      setLoadErr(errMsg(e));
    }
  }, [refreshChanges, refreshUnread]);

  /** Saves the latest in-memory draft. Returns true when the server has it. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    const r = ref.current;
    if (!r.c) return false;
    if (r.saving) {
      r.again = true;
      return false;
    }
    const parsed = siteContentSchema.safeParse(r.c);
    if (!parsed.success) {
      setIssues(
        parsed.error.issues.slice(0, 12).map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
      setSave('invalid');
      setSaveMsg('Not saved yet: fix the highlighted problems first.');
      return false;
    }
    setIssues([]);
    r.saving = true;
    setSave('saving');
    const sent = r.c;
    try {
      const res = await api<{ version: number }>('content/draft', {
        method: 'PUT',
        body: { version: r.version, data: parsed.data },
      });
      r.version = res.version;
      setVersion(res.version);
      const clean = ref.current.c === sent && !r.again;
      setSave(clean ? 'saved' : 'dirty');
      setSaveMsg(clean ? `Saved at ${now()}` : '');
      void refreshChanges();
      return clean;
    } catch (e) {
      if (e instanceof CmsApiError && e.status === 409) {
        r.conflict = true;
        setSave('conflict');
        setSaveMsg(e.message);
      } else {
        setSave('error');
        setSaveMsg(errMsg(e));
      }
      return false;
    } finally {
      r.saving = false;
      if (r.again) {
        r.again = false;
        timer.current = setTimeout(() => rerun.current(), 50);
      }
    }
  }, [refreshChanges]);

  useEffect(() => {
    rerun.current = () => void flush();
  }, [flush]);

  const edit = useCallback(
    (where: string, fn: (d: SiteContent) => void) => {
      const cur = ref.current.c;
      if (!cur) return;
      const next = structuredClone(cur);
      fn(next);
      ref.current.c = next;
      setC(next);
      setSave((s) => (s === 'conflict' ? s : 'dirty'));
      setLog((l) => [{ where, at: now() }, ...l.filter((x) => x.where !== where)].slice(0, 40));
      clearTimeout(timer.current);
      if (!ref.current.conflict) timer.current = setTimeout(() => void flush(), SAVE_DELAY);
    },
    [flush],
  );

  // auth
  useEffect(() => {
    if (configProblem()) return;
    setAuthFailHandler((status, code) => {
      if (status === 401 && code === 'OTP_REQUIRED') {
        setAuth('code'); // the Telegram code session ended or was locked out: ask for a new code
        setAuthMsg('');
      } else if (status === 401) {
        setAuth('out');
        setAuthMsg('Your session ended. Sign in again; unsaved edits on this page are kept.');
      } else setAuth('denied');
    });
    return onIdTokenChanged(cmsAuth(), async (u) => {
      setUser(u);
      if (!u) {
        setAuth('out');
        return;
      }
      const t = await u.getIdTokenResult();
      if (t.claims.admin === true) {
        // does the server want a Telegram code from this browser?
        let me: { otp: string; verified: boolean };
        try {
          me = await api<{ otp: string; verified: boolean }>('me');
        } catch (e) {
          setAuth('denied');
          setAuthMsg(errMsg(e));
          return;
        }
        if (me.otp === 'unavailable') {
          setAuth('denied');
          setAuthMsg(
            'Sign-in codes are required (ADMIN_OTP=on) but Telegram is not set up on the server. Set up Telegram, or set ADMIN_OTP=off in Netlify.',
          );
          return;
        }
        if (me.otp === 'required' && !me.verified) {
          setAuth('code');
          setAuthMsg('');
          return;
        }
        setAuth('in');
        setAuthMsg('');
        if (justSignedIn.current) {
          justSignedIn.current = false;
          void api('me?signin=1').catch(() => {});
        }
      } else {
        setAuth('denied');
        setAuthMsg(`${u.email ?? 'This account'} is not the owner of this site.`);
      }
    });
  }, []);

  useEffect(() => {
    if (auth === 'in' && !ref.current.c) void reload();
  }, [auth, reload]);

  // never lose an edit by closing the tab mid-save
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (save === 'dirty' || save === 'saving' || save === 'invalid' || save === 'error') e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [save]);

  const signIn = useCallback(async (emulatorEmail?: string) => {
    setAuthMsg('');
    try {
      justSignedIn.current = true;
      if (usingEmulator && emulatorEmail) {
        // The emulator accepts an unsigned Google credential; this path does not exist in production builds.
        const claims = {
          sub: 'emu-' + emulatorEmail,
          email: emulatorEmail,
          email_verified: true,
          name: 'Dubbaka Sathwik',
        };
        await signInWithCredential(cmsAuth(), GoogleAuthProvider.credential(JSON.stringify(claims)));
        return;
      }
      await signInWithPopup(cmsAuth(), new GoogleAuthProvider());
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request')
        setAuthMsg(
          code === 'auth/popup-blocked'
            ? 'The sign-in window was blocked. Allow pop-ups for this site.'
            : errMsg(e),
        );
    }
  }, []);

  const codeDone = useCallback(() => {
    justSignedIn.current = false;
    setAuth('in');
    setAuthMsg('');
    void api('me?signin=1').catch(() => {});
  }, []);

  const lock = useCallback(async () => {
    await flush();
    await api('sessions/end', { method: 'POST', body: {} }).catch(() => {}); // end this browser's code session too
    await signOut(cmsAuth());
    setAuthMsg('');
  }, [flush]);

  const value = useMemo<Ctx>(
    () => ({
      auth,
      authMsg,
      user,
      signIn,
      codeDone,
      lock,
      c,
      version,
      getVersion: () => ref.current.version,
      loadErr,
      save,
      saveMsg,
      issues,
      edit,
      flush,
      reload,
      changed: chg?.changed ?? [],
      publishedVersion: chg?.publishedVersion ?? null,
      refreshChanges,
      log,
      clearLog: () => setLog([]),
      toast,
      toastMsg,
      toastAction,
      unread,
      refreshUnread,
    }),
    [
      auth,
      authMsg,
      user,
      signIn,
      codeDone,
      lock,
      c,
      version,
      loadErr,
      save,
      saveMsg,
      issues,
      edit,
      flush,
      reload,
      chg,
      refreshChanges,
      log,
      toast,
      toastMsg,
      toastAction,
      unread,
      refreshUnread,
    ],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

/** Human names for the server's change keys (sections.projects → Projects). */
export const CHANGE_LABEL: Record<string, string> = {
  order: 'Section order',
  bot: 'Bot studio',
  seo: 'SEO & discovery',
  settings: 'Settings',
};
