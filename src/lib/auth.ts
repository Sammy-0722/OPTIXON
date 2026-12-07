// lib/auth.ts
// Client-side auth helpers. Replace the body of each function with a call to your real API.
// Every function resolves on success and throws an Error (with a user-readable message) on failure.

export type AuthMode = "login" | "signup";

export interface AuthPayload {
  name?: string;
  email: string;
  password: string;
}

export interface Session {
  name: string;
  email: string;
}

export const SESSION_COOKIE = "optixon_session";
export const SESSION_STORAGE_KEY = "optixon_user";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function persistSession(session: Session) {
  // Cookie lets a Next.js middleware guard /dashboard; localStorage lets the UI read the user.
  document.cookie = `${SESSION_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 7}; samesite=lax`;
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* storage can be blocked; the cookie is enough to continue */
  }
}

export function clearSession() {
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0`;
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Log in or create an account. Currently accepts any valid credentials. */
export async function authenticate(mode: AuthMode, payload: AuthPayload): Promise<Session> {
  await wait(700);
  // TODO: replace with your API call, e.g.
  // const res = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  // if (!res.ok) throw new Error((await res.json()).message ?? "Something went wrong");
  void mode;
  const session: Session = {
    name: payload.name?.trim() || payload.email.split("@")[0],
    email: payload.email,
  };
  persistSession(session);
  return session;
}

/** Continue with Google or GitHub. */
export async function oauthSignIn(provider: "google" | "github"): Promise<Session> {
  await wait(600);
  // TODO: e.g. signIn(provider) from next-auth, or window.location.href = `/api/auth/${provider}`
  const session: Session = { name: provider === "google" ? "Google user" : "GitHub user", email: `${provider}@optixon.local` };
  persistSession(session);
  return session;
}

/** Send a password reset email. */
export async function requestPasswordReset(email: string): Promise<void> {
  await wait(700);
  // TODO: await fetch("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
  void email;
}