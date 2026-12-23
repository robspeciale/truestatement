"use client";

import { createContext, useContext } from "react";
import type { PublicSupabaseConfig } from "@/lib/supabase/env";

export type AuthStatus =
  | "loading"
  | "unavailable"
  | "config-error"
  | "signed-out"
  | "signed-in"
  | "recovery";

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthContextValue {
  status: AuthStatus;
  config: PublicSupabaseConfig | null;
  user: AuthUser | null;
  accessToken: string | null;
  error: string | null;
  signUp: (email: string, password: string) => Promise<"ok" | "confirm">;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  retryConfig: () => void;
  continueOffline: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return value;
}
