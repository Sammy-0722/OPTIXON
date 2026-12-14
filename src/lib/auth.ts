// lib/auth.ts
export type AuthMode = "login" | "signup";

export interface AuthPayload {
  name?: string;
  email: string;
  password: string;
}

export interface Session {
  id?: string;
  name: string;
  email: string;
  role?: string;
  tenantId?: string;
  token: string;
  expiresAt?: string;
}

export const SESSION_COOKIE = "optixon_session";
export const AUTH_TOKEN_STORAGE_KEY = "optixon_auth_token";
export const SESSION_STORAGE_KEY = "optixon_user";

function apiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:5015`;
  }
  return "http://localhost:5015";
}

function persistSession(session: Session) {
  const maxAge = 60 * 60 * 24 * 7;
  document.cookie = `${SESSION_COOKIE}=1; path=/; max-age=${maxAge}; samesite=lax`;
  try {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, session.token);
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* storage can be blocked; the cookie is enough to continue */
  }
}

export function clearSession() {
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0`;
  try {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Log in or create an account against the .NET Auth API. */
export async function authenticate(mode: AuthMode, payload: AuthPayload): Promise<Session> {
  const endpoint = mode === "signup" ? "/api/Auth/register" : "/api/Auth/login";
  const cleanName = payload.name?.trim() || payload.email.split("@")[0];

  const body =
    mode === "signup"
      ? {
          email: payload.email.trim(),
          password: payload.password,
          fullName: cleanName,
          name: cleanName,
        }
      : {
          email: payload.email.trim(),
          password: payload.password,
        };

  const res = await fetch(`${apiBase()}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message ?? data.title ?? "Authentication failed");
  }

  const token: string = data.token ?? "";
  if (!token) {
    throw new Error("Token missing in authentication response");
  }

  const user = data.user ?? {};
  const session: Session = {
    id: user.id,
    name: user.fullName ?? user.name ?? cleanName,
    email: user.email ?? payload.email.trim(),
    role: user.role,
    tenantId: user.tenantId,
    token,
    expiresAt: data.expiresAt,
  };

  persistSession(session);
  return session;
}

/** Send a password reset email. */
export async function requestPasswordReset(email: string): Promise<void> {
  const res = await fetch(`${apiBase()}/api/Auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim() }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message ?? "Could not send password reset request");
  }
}