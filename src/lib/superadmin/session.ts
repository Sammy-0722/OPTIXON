"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { SuperAdminUser } from "./api";

// The super admin session is kept under its OWN key. It is deliberately not "optixon_auth_token":
// that key is the company app's login, and sharing it would sign a company user out (or sign the
// super admin in as a company) whenever both are used in the same browser.
const SESSION_KEY = "optixon_superadmin_session";

export type Session = {
  token: string;
  expiresAt: string;
  user: SuperAdminUser;
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  window.addEventListener("storage", callback); // other tabs
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function getSnapshot(): string | null {
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

export function saveSession(session: Session): void {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // storage blocked: the user will have to sign in again after a reload
  }
  emit();
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
  emit();
}

function parseSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<Session>;
    if (
      typeof s.token !== "string" ||
      s.token === "" ||
      typeof s.expiresAt !== "string" ||
      !s.user ||
      s.user.role !== "SuperAdmin"
    ) {
      return null;
    }
    return { token: s.token, expiresAt: s.expiresAt, user: s.user };
  } catch {
    return null;
  }
}

const noopSubscribe = () => () => {};

// ready is false while the page is still server-rendered / hydrating, so the login form
// does not flash for someone who is already signed in.
export function useSuperAdminSession(): { ready: boolean; session: Session | null } {
  const ready = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const session = useMemo(() => parseSession(raw), [raw]);
  return { ready, session };
}