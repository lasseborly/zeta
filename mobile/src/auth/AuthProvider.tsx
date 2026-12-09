import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Platform } from "react-native";

import { forgetEverything, ME, readStored, writeStored } from "../cache";
import ThetaCalls from "../../modules/theta-calls";
import { forgetVoipSubscription } from "../experiments/calls/voip";
import { takeOldLoginLinks } from "../shell/routes";
import { apiFetch, errorCode } from "./http";
import { afterRead, readStoredSession } from "./storedSession";
import { noSavedLoginsSheet } from "./savedLogins";
import { forgetDockCounts, freshCounts, waitForFreshCounts } from "../shell/dockCounts";

/**
 * The app owns the session (theta-internal/plans/superpowers/specs/2026-09-23-native-app-revised.md §1).
 *
 * Login is `POST /sessions`; its token goes to SecureStore (Keychain /
 * Keystore) and every native call carries it as a bearer. The same response's
 * `Set-Cookie: _t` lands in the native cookie store the WebViews read, and the
 * shell mounts only after login — so the web tabs start logged in on the SAME
 * session row, and "Mine aktive logins" shows one device.
 */

export type Me = {
  id: number;
  name: string | null;
  email: string;
  avatar: { small: string; medium: string; large: string } | null;
  /** `unreadMessageCount` moves with every new message, also in a conversation already unread (optional: older servers omit it). */
  badges: { unreadNotificationCount: number; unreadConversationCount: number; unreadMessageCount?: number };
  /** `invite`: may make personal invitation links (OSO-454; optional: older servers omit it). */
  can: { administerSite: boolean; invite?: boolean };
  /** The UI language the person chose (Udseende, in the app or on the web); null until they choose (optional: older servers omit it). */
  locale?: string | null;
  /** The colour theme the person chose (Udseende, in the app or on the web); null until they choose (optional: older servers omit it). */
  theme?: string | null;
  /** The rest of Udseende (OSO-1243/1244/1245): Tekststørrelse, Ekstra tydelig tekst, Høj kontrast; null until chosen (optional: older servers omit them). */
  textSize?: string | null;
  boldText?: boolean | null;
  highContrast?: boolean | null;
  /** Show the welcome screen (OSO-974): a new account, never welcomed, in no group (optional: older servers omit it). */
  welcome?: boolean;
  /** Moves when somebody else posts in one of your groups; only compared (optional: older servers omit it). */
  groupActivity?: string | null;
  /** False for an account with no password (OSO-1081: an event sign-up's); older servers omit it, read as true. */
  hasPassword?: boolean;
  /** "Hvem kan skrive til dig" (OSO-1341): true = only people I share a group with (optional: older servers omit it). */
  dmSharedGroupsOnly?: boolean;
  /** The experiments granted to this person on /admin (optional: older servers omit it). */
  experiments?: string[];
  /** Granted AND switched on by the person, on every device (OSO-1075; optional: older servers omit it). */
  enabledExperiments?: string[];
  /**
   * Verification is required to take part (OSO-1577): whether this account is verified and how, the date the
   * rule starts (null: no rule) and whether it has started. Read-only is `enforced && !isVerified`
   * (src/verification/gate.ts). Optional: older servers omit it.
   */
  verification?: { isVerified: boolean; method: "mitid" | "theta" | null; requiredFrom: string | null; enforced: boolean };
};

/** Why the login screen is showing, when it is not a plain launch: worded in src/i18n/messages/auth.ts. */
export type SignedOutNotice = "loggedOut" | "loginBroken" | "accountDeleted" | "linkRetired";
export type LoginError = "invalidCredentials" | "invalidCode" | "rateLimited" | "offline" | "unknown" | SignupCodeRefusal;
/**
 * Why open sign-up's code was refused (2026-12-08): the 401's `fields[0].code`
 * (backend signup-requests.ts). A server that gives none is `invalidCode`.
 */
export type SignupCodeRefusal = "signupCodeWrong" | "signupCodeExpired" | "signupCodeTooManyTries";
const SIGNUP_REFUSALS: readonly SignupCodeRefusal[] = ["signupCodeWrong", "signupCodeExpired", "signupCodeTooManyTries"];
/** What open sign-up's form can be refused for, beyond a login's: a field the server named (`422`). */
export type SignupError = LoginError | { field: "firstName" | "lastName" | "email" | "password" | null; message: string };

export type AuthState =
  | { status: "loading" }
  /** A stored session that could not be checked — no network. Not a logout. */
  | { status: "offline" }
  | { status: "signedOut"; notice?: SignedOutNotice }
  | { status: "signedIn"; token: string; me: Me };

type AuthApi = {
  state: AuthState;
  /** Signed in on what was kept (src/cache.ts) while the server does not answer (OSO-1068). */
  offline: boolean;
  /** Resolves to what went wrong, or null on success. */
  login: (login: string, password: string) => Promise<LoginError | null>;
  /**
   * Mail a login link and its code (OSO-866, OSO-1056) — the link opens this
   * app, which redeems it. The server answers 202 whether or not the address
   * has an account, so null here means "sent, if there is one".
   */
  requestCode: (email: string) => Promise<LoginError | null>;
  /** Sign in with the code from that mail. Every refusal is `invalidCode`. */
  loginWithCode: (email: string, code: string) => Promise<LoginError | null>;
  /**
   * OPEN SIGN-UP (2026-11-27), step one: the name, the address and a password.
   * The server answers 202 for every address and mails a code; this answers
   * this phone's key for the request (the code is spent only with it), or what
   * went wrong. No account exists until `signupWithCode`.
   */
  requestSignup: (input: { firstName: string; lastName: string; email: string; password: string; request?: string }) => Promise<{ request: string } | { error: SignupError }>;
  /**
   * Open sign-up, step two: the code makes the account (or signs the address's account in). A refusal is
   * why, when the server says (`SignupCodeRefusal`), else `invalidCode`.
   */
  signupWithCode: (email: string, code: string, request: string) => Promise<LoginError | null>;
  /**
   * "Jeg har glemt min adgangskode": a mail with a link to set a new one
   * (`POST /password-resets`). The server answers 202 for every address, so
   * only a refusal about the caller (too many, offline) comes back.
   */
  requestPasswordReset: (email: string) => Promise<LoginError | null>;
  logout: (notice?: SignedOutNotice) => Promise<void>;
  /** The session died somewhere else (a 401 from any call): back to the login screen. */
  expired: () => void;
  /** The account was deleted (from the web's settings): forget the session locally, say so. */
  accountDeleted: () => void;
  /** Check the stored session again (from the offline screen). */
  retry: () => void;
  /** Read /me now, not at the next poll — after a write that moves a badge (mark read). */
  refreshMe: () => Promise<void>;
  /**
   * The guard a server-bound registration keeps (calls' VoIP row): taken when
   * it starts, it answers false once a logout has begun or the session was
   * signed out since.
   */
  sessionGuard: () => () => boolean;
};

const TOKEN_KEY = "theta.session";
const ME_POLL_MS = 15_000;
/** How long a launch on the kept `/me` waits for the real one before saying it is offline. */
const CHECK_PATIENCE_MS = 8000;

const AuthContext = createContext<AuthApi | null>(null);

export function useAuth(): AuthApi {
  const a = useContext(AuthContext);
  if (!a) throw new Error("AuthProvider missing");
  return a;
}

/** Auth, or null where there is none (fixture mode). */
export function useAuthMaybe(): AuthApi | null {
  return useContext(AuthContext);
}

/** Signed in on what was kept, with no answer from the server (OSO-1068); never in fixture mode. */
export function useOffline(): boolean {
  return useContext(AuthContext)?.offline ?? false;
}

/** The token, for callers outside React (the DM transport). */
export function useSessionToken(): string | null {
  const { state } = useAuth();
  return state.status === "signedIn" ? state.token : null;
}

function loginError(status: number, body: unknown): LoginError {
  const code = errorCode(body);
  if (code === "invalidCredentials") return "invalidCredentials";
  if (code === "rateLimited" || status === 429) return "rateLimited";
  if (status === 0) return "offline";
  return "unknown";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const [offline, setOffline] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  // The `/me` last written for the next launch (below).
  const keptMe = useRef<string | null>(null);
  // /me reads overlap (the launch check, the poll, a mark-read's refresh):
  // only the newest ASKED may land, or an older answer puts a stale badge back.
  const meAsked = useRef(0);
  const meApplied = useRef(0);
  // The poll's reads in a row without an answer: one alone is a blip (iOS's
  // first request after the background often fails), two are a line gone.
  const meMisses = useRef(0);

  // The session a registration belongs to: every sign-out starts the next, so
  // a registration answered after it stores nothing.
  const sessionCounter = useRef(0);
  // A logged-out session: no registration starts from the logout on, not even
  // in the render before the state says signed out; the next sign-in ends it.
  const loggingOut = useRef(false);

  const signOutLocally = useCallback(async (notice?: SignedOutNotice) => {
    sessionCounter.current++;
    const s = stateRef.current;
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    // Calls (OSO-1657): the native copy of the session goes, and the VoIP row with
    // the token that made it, best-effort and not waited for (a logout already took it, before the revoke).
    ThetaCalls?.setSession(null);
    // The call kept for "Hvordan var opkaldet?" was this account's: the next one must not be asked about it.
    if (typeof ThetaCalls?.takeEndedCall === "function") ThetaCalls.takeEndedCall();
    void forgetVoipSubscription(s.status === "signedIn" ? s.token : null);
    // forgetEverything removes the file: the next sign-in writes it again.
    keptMe.current = null;
    forgetDockCounts();
    setOffline(false);
    setState({ status: "signedOut", notice });
  }, []);

  // Signed out, by any path — logout, expiry, "Slet konto", or a launch with
  // no session: the last user's cache and drafts go (src/cache.ts), and the
  // faces of their conversations with them (OSO-951: shortcuts, Siri's
  // suggestions, message notifications).
  useEffect(() => {
    if (state.status !== "signedOut") return;
    forgetEverything();
  }, [state.status]);

  // The stored session could not be read on a locked phone (OSO-1657): how many
  // launches waited for the front, and whether one waits now.
  const lockedRetries = useRef(0);
  const unreadable = useRef(false);

  // A stored token is only a session if the server still agrees. No answer at
  // all is "offline", not "logged out": the token stays, and logging in again
  // would only make a second session.
  // With the last `/me` kept (src/cache.ts), the app opens on it at once and
  // asks the server meanwhile (OSO-1068): no wait at launch, and no network is
  // a toast over what was kept, not "Ingen forbindelse". Without it (the first
  // launch after an update), the launch waits for the answer, as before.
  const check = useCallback(async () => {
    setState({ status: "loading" });
    const stored = await readStoredSession(TOKEN_KEY);
    // A locked phone (a VoIP push launched the app in the background, OSO-1657):
    // not signed out. It stays loading and reads again when the app comes to the
    // front; any other refused read is a sign-out, as before.
    const next = afterRead(stored, { os: Platform.OS, appState: AppState.currentState, retries: lockedRetries.current });
    if (next === "wait") {
      lockedRetries.current++;
      unreadable.current = true;
      return;
    }
    if (stored.status !== "found") return setState({ status: "signedOut" });
    lockedRetries.current = 0;
    const token = stored.token;
    const kept = readStored<Me>(ME);
    if (kept) {
      // The dock waits for the server's counts before it compares (OSO-1339).
      waitForFreshCounts();
      setState({ status: "signedIn", token, me: kept });
    }
    // A slow line is said to be one, but its answer still counts when it comes —
    // unless a newer read answered first, or this session is over.
    const asked = ++meAsked.current;
    const patience = kept
      ? setTimeout(() => {
          const s = stateRef.current;
          if (s.status === "signedIn" && s.token === token && meApplied.current < asked) setOffline(true);
        }, CHECK_PATIENCE_MS)
      : null;
    const res = await apiFetch("/me", { token });
    if (patience) clearTimeout(patience);
    // Signed out meanwhile (a 401 from another call, Log ud): this answer is too late.
    const now = stateRef.current;
    if (kept && (now.status !== "signedIn" || now.token !== token)) return;
    const me = (res.body as { data?: Me | null } | null)?.data;
    // Kept: the shell's own /me reads may have answered meanwhile, and the newest wins.
    if (res.status === 200 && me) {
      if (asked < meApplied.current) return;
      meApplied.current = asked;
      freshCounts(me);
      setOffline(false);
      return setState({ status: "signedIn", token, me });
    }
    if (res.status === 0 || res.status >= 500) {
      if (!kept) return setState({ status: "offline" });
      if (asked > meApplied.current) setOffline(true);
      return;
    }
    // Kept, the member was looking at the app: say why it went.
    await signOutLocally(kept ? "loggedOut" : undefined);
  }, [signOutLocally]);

  // The `/me` the next launch opens with.
  useEffect(() => {
    if (state.status !== "signedIn") return;
    const text = JSON.stringify(state.me);
    if (text === keptMe.current) return;
    keptMe.current = text;
    writeStored(ME, state.me);
  }, [state]);

  useEffect(() => {
    check();
  }, [check]);

  // The session could not be read at launch (locked): again once the app is in front.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active" || !unreadable.current) return;
      unreadable.current = false;
      check();
    });
    return () => sub.remove();
  }, [check]);

  const refreshMe = useCallback(async () => {
    const s = stateRef.current;
    if (s.status !== "signedIn") return;
    const token = s.token;
    const asked = ++meAsked.current;
    const res = await apiFetch("/me", { token });
    // Only if still signed in: a poll in flight when the session ended some
    // other way (logout, "Slet konto") must not replace that notice with its own.
    const now = stateRef.current;
    if (now.status !== "signedIn" || now.token !== token) return;
    if (res.status === 401) return signOutLocally("loggedOut");
    // The poll is also how the app learns the line is gone, or back — not a
    // server error (a deploy), and not an older read than one that answered.
    if (res.status === 0) {
      if (asked > meApplied.current && ++meMisses.current >= 2) setOffline(true);
      return;
    }
    const me = (res.body as { data?: Me | null } | null)?.data;
    if (res.status !== 200 || !me || asked < meApplied.current) return;
    meApplied.current = asked;
    freshCounts(me);
    meMisses.current = 0;
    setOffline(false);
    // The same answer keeps the same state: a new object every poll (15 s)
    // changed this context for everything under it, and every row and message
    // on screen was drawn again for nothing (Thea, 2026-12-03).
    if (JSON.stringify(now.me) === JSON.stringify(me)) return;
    setState({ status: "signedIn", token, me });
  }, [signOutLocally]);

  // /me for the dock's badges and avatar, while the app is in front.
  useEffect(() => {
    if (state.status !== "signedIn") return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (!timer) timer = setInterval(refreshMe, ME_POLL_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    start();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        refreshMe();
        start();
      } else stop();
    });
    return () => {
      stop();
      sub.remove();
    };
    // Re-arm only when the session changes, not on every /me answer.
  }, [state.status === "signedIn" ? state.token : null, refreshMe]); // eslint-disable-line react-hooks/exhaustive-deps

  const sessionGuard = useCallback(() => {
    const session = sessionCounter.current;
    return () => !loggingOut.current && sessionCounter.current === session;
  }, []);

  // A password, a code and a link end the same way: an AuthenticatedSession whose
  // bearer token goes to SecureStore.
  /** `refusal`: what a refusal is, when the caller reads more of the answer than `loginError` does. */
  const signIn = useCallback(
    async (path: string, body: unknown, refusal: (status: number, body: unknown) => LoginError = loginError): Promise<LoginError | null> => {
      const res = await apiFetch(path, { method: "POST", body });
      const data = (res.body as { data?: { token?: string; user?: Me } } | null)?.data;
      if (res.status >= 200 && res.status < 300 && data?.token && data.user) {
        await SecureStore.setItemAsync(TOKEN_KEY, data.token);
        loggingOut.current = false;
        setState({ status: "signedIn", token: data.token, me: data.user });
        return null;
      }
      return refusal(res.status, res.body);
    },
    [],
  );

  const login = useCallback(
    (loginName: string, password: string) => signIn("/sessions", { login: loginName.trim(), password }),
    [signIn],
  );

  const requestCode = useCallback(async (email: string): Promise<LoginError | null> => {
    const res = await apiFetch("/login-codes", { method: "POST", body: { email: email.trim() } });
    return res.status >= 200 && res.status < 300 ? null : loginError(res.status, res.body);
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<LoginError | null> => {
    const res = await apiFetch("/password-resets", { method: "POST", body: { login: email.trim() } });
    return res.status >= 200 && res.status < 300 ? null : loginError(res.status, res.body);
  }, []);

  const loginWithCode = useCallback(
    async (email: string, code: string): Promise<LoginError | null> => {
      const error = await signIn("/login-codes/redeem", { email: email.trim(), code });
      return error === "invalidCredentials" ? "invalidCode" : error;
    },
    [signIn],
  );

  const requestSignup = useCallback(
    async (input: { firstName: string; lastName: string; email: string; password: string; request?: string }): Promise<{ request: string } | { error: SignupError }> => {
      const res = await apiFetch("/signup-requests", {
        method: "POST",
        body: {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: input.email.trim(),
          password: input.password,
          // The key this phone already holds: its earlier codes keep working (backend signup-requests.ts).
          ...(input.request ? { request: input.request } : {}),
        },
      });
      const body = res.body as { data?: { request?: string }; error?: { code?: string; message?: string; fields?: { path?: string; message?: string }[] | null } } | null;
      if (res.status >= 200 && res.status < 300 && body?.data?.request) return { request: body.data.request };
      // A field the server named (a short password, a malformed address): said under it, in the server's words.
      const field = body?.error?.code === "validationFailed" ? body.error.fields?.[0] : undefined;
      if (field?.message) {
        const known = ["firstName", "lastName", "email", "password"] as const;
        const name = known.find((k) => k === field.path) ?? null;
        return { error: { field: name, message: field.message } };
      }
      return { error: loginError(res.status, res.body) };
    },
    [],
  );

  const signupWithCode = useCallback(
    async (email: string, code: string, request: string): Promise<LoginError | null> => {
      return signIn("/signup-requests/redeem-code", { email: email.trim(), code, request }, (status, body) => {
        const error = loginError(status, body);
        if (error !== "invalidCredentials") return error;
        const fields = (body as { error?: { fields?: { path?: string; code?: string }[] | null } } | null)?.error?.fields;
        const reason = fields?.find((f) => f.path === "code")?.code;
        return SIGNUP_REFUSALS.find((r) => r === reason) ?? "invalidCode";
      });
    },
    [signIn],
  );

  // An old login mail's link that opened the app (src/shell/routes.ts
  // `isOldLoginLink`): the mail is code-only since 2026-12-01 and nothing
  // redeems it. Signed out, the login screen says the link is gone; signed in,
  // the app has just opened. Taken once the stored session is checked, so a
  // cold start knows which.
  useEffect(() => {
    if (state.status === "loading") return;
    return takeOldLoginLinks(() => {
      if (stateRef.current.status === "signedOut") setState({ status: "signedOut", notice: "linkRetired" });
    });
  }, [state.status]);

  // Unregister the device BEFORE the session goes: afterwards nothing can
  // authenticate the removal, and the phone would keep the last user's pushes.
  const logout = useCallback(
    async (notice?: SignedOutNotice) => {
      // Signed out on purpose (another account, the phone handed over): no sheet of saved logins.
      noSavedLoginsSheet();
      const s = stateRef.current;
      if (s.status === "signedIn") {
        loggingOut.current = true;
        sessionCounter.current++;
        await forgetVoipSubscription(s.token, { wait: true });
        const revoke = () => apiFetch("/sessions/current", { method: "DELETE", token: s.token });
        await revoke();
      }
      await signOutLocally(notice);
    },
    [signOutLocally],
  );

  const expired = useCallback(() => {
    if (stateRef.current.status === "signedIn") signOutLocally("loggedOut");
  }, [signOutLocally]);

  // The account is gone (the web's "Slet konto", OSO-692/782): its session and
  // push subscriptions went with it on the server, so there is nothing to
  // revoke — only the local copies to forget.
  const accountDeleted = useCallback(() => {
    noSavedLoginsSheet();
    signOutLocally("accountDeleted");
  }, [signOutLocally]);

  const api = useMemo(
    () => ({ state, offline, login, requestCode, loginWithCode, requestSignup, signupWithCode, requestPasswordReset, logout, expired, accountDeleted, retry: check, refreshMe, sessionGuard }),
    [state, offline, login, requestCode, loginWithCode, requestSignup, signupWithCode, requestPasswordReset, logout, expired, accountDeleted, check, refreshMe, sessionGuard],
  );
  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>;
}
