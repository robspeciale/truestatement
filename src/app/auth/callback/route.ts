import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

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
    return NextResponse.redirect(new URL("/auth/error", request.url));
  }
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.redirect(new URL("/auth/error", request.url));
  }
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/auth/error", request.url));
  }
  return NextResponse.redirect(new URL(next, request.url));
}
