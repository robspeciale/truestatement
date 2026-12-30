import { type NextRequest } from "next/server";
import { createRouteSupabase, redirectOnRequestHost } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export type AllowedEmailOtpType = "recovery" | "invite" | "email" | "magiclink";

export function allowedEmailOtpType(value: string | null): AllowedEmailOtpType | null {
  if (value === "recovery" || value === "invite" || value === "email" || value === "magiclink") {
    return value;
  }
  return null;
}

export function defaultNextPath(type: AllowedEmailOtpType): string {
  switch (type) {
    case "recovery":
      return "/auth/update-password";
    case "invite":
      return "/auth/update-password?type=invite";
    case "email":
    case "magiclink":
      return "/";
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

function safeNext(request: NextRequest, fallback: string): string {
  const raw = request.nextUrl.searchParams.get("next") ?? fallback;
  const target = URL.parse(raw, request.nextUrl.origin);
  if (
    target &&
    ["http:", "https:"].includes(target.protocol) &&
    target.host === request.nextUrl.host &&
    !target.pathname.startsWith("//")
  ) {
    return `${target.pathname}${target.search}${target.hash}`;
  }
  return fallback;
}

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = allowedEmailOtpType(request.nextUrl.searchParams.get("type"));
  if (!tokenHash || !type) {
    return redirectOnRequestHost(request, "/auth/error");
  }
  const next = safeNext(request, defaultNextPath(type));
  const success = redirectOnRequestHost(request, next);
  const supabase = createRouteSupabase(request, success);
  if (!supabase) {
    return redirectOnRequestHost(request, "/auth/error");
  }
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    return redirectOnRequestHost(request, "/auth/error");
  }
  return success;
}
