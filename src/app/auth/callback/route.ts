import { type NextRequest } from "next/server";
import { createRouteSupabase, redirectOnRequestHost } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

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
  const code = request.nextUrl.searchParams.get("code");
  const type = request.nextUrl.searchParams.get("type");
  const next = safeNext(request, type === "recovery" ? "/auth/update-password" : "/");
  if (!code) {
    return redirectOnRequestHost(request, "/auth/error");
  }
  const success = redirectOnRequestHost(request, next);
  const supabase = createRouteSupabase(request, success);
  if (!supabase) {
    return redirectOnRequestHost(request, "/auth/error");
  }
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return redirectOnRequestHost(request, "/auth/error");
  }
  return success;
}
