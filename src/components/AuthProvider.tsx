"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import type { PublicSupabaseConfig } from "@/lib/supabase/env";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { AUTH_FAILED, AUTH_UNAVAILABLE } from "@/lib/auth-messages";
import { loadPublicConfig, type PublicConfigResult } from "@/lib/public-config";
import { signOutAndClear } from "@/lib/sign-out";
import { AuthContext, type AuthContextValue, type AuthStatus, type AuthUser } from "./AuthContext";

function userFrom(session: Session | null): AuthUser | null {
  const id = session?.user?.id;
  const email = session?.user?.email;
  if (!id || !email) {
    return null;
  }
  return { id, email };
}

function onRecoveryPath(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return window.location.pathname.startsWith("/auth/update-password");
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [config, setConfig] = useState<PublicSupabaseConfig | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const configLoad = useRef(0);

  const applySession = useCallback((session: Session | null, recovery: boolean) => {
    const next = userFrom(session);
    setUser(next);
    setAccessToken(session?.access_token ?? null);
    if (!next) {
      setStatus("signed-out");
      return;
    }
    setStatus(recovery || onRecoveryPath() ? "recovery" : "signed-in");
  }, []);

  const applyConfigResult = useCallback(
    async (result: PublicConfigResult, loadId: number) => {
      if (loadId !== configLoad.current) {
        return;
      }
      if (result.kind === "unconfigured") {
        setConfig(null);
        setClient(null);
        setStatus("unavailable");
        return;
      }
      if (result.kind === "error") {
        setConfig(null);
        setClient(null);
        setStatus("config-error");
        return;
      }
      const supabase = createBrowserSupabase(result.supabase);
      const { data } = await supabase.auth.getSession();
      if (loadId !== configLoad.current) {
        return;
      }
      setConfig(result.supabase);
      setClient(supabase);
      applySession(data.session, false);
    },
    [applySession],
  );

  useEffect(() => {
    let cancelled = false;
    const loadId = ++configLoad.current;
    void (async () => {
      const result = await loadPublicConfig();
      if (cancelled) {
        return;
      }
      await applyConfigResult(result, loadId);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyConfigResult]);

  useEffect(() => {
    const onOnline = () => {
      if (status !== "config-error") {
        return;
      }
      setStatus("loading");
      const loadId = ++configLoad.current;
      void loadPublicConfig().then((result) => applyConfigResult(result, loadId));
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [applyConfigResult, status]);

  const retryConfig = useCallback(() => {
    setStatus("loading");
    setError(null);
    const loadId = ++configLoad.current;
    void loadPublicConfig().then((result) => applyConfigResult(result, loadId));
  }, [applyConfigResult]);

  const continueOffline = useCallback(() => {
    setConfig(null);
    setClient(null);
    setUser(null);
    setAccessToken(null);
    setStatus("unavailable");
  }, []);

  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((event, session) => {
      applySession(session, event === "PASSWORD_RECOVERY");
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [client, applySession]);

  const redirectTo = useCallback((path: string) => {
    if (typeof window === "undefined") return undefined;
    return `${window.location.origin}${path}`;
  }, []);

  const signUp = useCallback<AuthContextValue["signUp"]>(
    async (email, password) => {
      if (!client) throw new Error(AUTH_UNAVAILABLE);
      setError(null);
      const { data, error: signError } = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: redirectTo("/auth/callback") },
      });
      if (signError) {
        setError(AUTH_FAILED);
        throw new Error(AUTH_FAILED);
      }
      if (!data.session) {
        return "confirm";
      }
      applySession(data.session, false);
      return "ok";
    },
    [applySession, client, redirectTo],
  );

  const signIn = useCallback<AuthContextValue["signIn"]>(
    async (email, password) => {
      if (!client) throw new Error(AUTH_UNAVAILABLE);
      setError(null);
      const { data, error: signError } = await client.auth.signInWithPassword({ email, password });
      if (signError) {
        setError(AUTH_FAILED);
        throw new Error(AUTH_FAILED);
      }
      applySession(data.session, false);
    },
    [applySession, client],
  );

  const signOut = useCallback(async () => {
    if (!client) return;
    setError(null);
    try {
      await signOutAndClear(
        () => client.auth.signOut({ scope: "local" }),
        () => applySession(null, false),
      );
    } catch {
      // Local session is already cleared in finally.
    }
  }, [applySession, client]);

  const resetPassword = useCallback<AuthContextValue["resetPassword"]>(
    async (email) => {
      if (!client) throw new Error(AUTH_UNAVAILABLE);
      setError(null);
      const { error: resetError } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: redirectTo("/auth/callback?type=recovery"),
      });
      if (resetError) {
        setError(AUTH_FAILED);
        throw new Error(AUTH_FAILED);
      }
    },
    [client, redirectTo],
  );

  const updatePassword = useCallback<AuthContextValue["updatePassword"]>(
    async (password) => {
      if (!client) throw new Error(AUTH_UNAVAILABLE);
      setError(null);
      const { error: updateError } = await client.auth.updateUser({ password });
      if (updateError) {
        setError(AUTH_FAILED);
        throw new Error(AUTH_FAILED);
      }
      setStatus("signed-in");
    },
    [client],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      config,
      user,
      accessToken,
      error,
      signUp,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      retryConfig,
      continueOffline,
    }),
    [
      status,
      config,
      user,
      accessToken,
      error,
      signUp,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      retryConfig,
      continueOffline,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
