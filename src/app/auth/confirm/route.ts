import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export type AllowedEmailOtpType = "recovery" | "signup" | "email" | "magiclink";

export function allowedEmailOtpType(value: string | null): AllowedEmailOtpType | null {
  if (value === "recovery" || value === "signup" || value === "email" || value === "magiclink") {
    return value;
  }
  return null;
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
  const next = safeNext(request, type === "recovery" ? "/auth/update-password" : "/");
  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL("/auth/error", request.url));
  }
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.redirect(new URL("/auth/error", request.url));
  }
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    return NextResponse.redirect(new URL("/auth/error", request.url));
  }
  return NextResponse.redirect(new URL(next, request.url));
}
