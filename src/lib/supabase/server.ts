import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicSupabaseConfig } from "./env";

/** Redirect on the Host the browser used (127.0.0.1 vs localhost must match cookies). */
export function redirectOnRequestHost(request: NextRequest, path: string): NextResponse {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const proto = request.nextUrl.protocol === "https:" ? "https" : "http";
  return NextResponse.redirect(new URL(path, `${proto}://${host}`));
}

/** Auth client that writes session cookies onto a Route Handler redirect. */
export function createRouteSupabase(request: NextRequest, response: NextResponse) {
  const config = publicSupabaseConfig();
  if (!config) {
    return null;
  }
  const secure = request.nextUrl.protocol === "https:";
  return createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, { ...options, secure, httpOnly: false, path: "/" });
        });
      },
    },
  });
}
