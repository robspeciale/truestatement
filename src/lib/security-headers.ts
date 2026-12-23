function supabaseConnectSrc(): string {
  const extras = ["https://*.supabase.co"];
  for (const raw of [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_URL]) {
    if (!raw) continue;
    try {
      extras.unshift(new URL(raw).origin);
    } catch {
      /* ignore invalid env */
    }
  }
  return ["'self'", ...new Set(extras)].join(" ");
}

/**
 * CSP for HTML responses. Next 16 needs a per-request nonce on script-src
 * (set in src/proxy.ts). Do not also send this from next.config headers() —
 * a second CSP header is ANDed and would drop the nonce.
 */
export function contentSecurityPolicy(opts: { nonce: string; isDev?: boolean }): string {
  const script = [
    "'self'",
    `'nonce-${opts.nonce}'`,
    "'strict-dynamic'",
    opts.isDev ? "'unsafe-eval'" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const connect = opts.isDev ? `${supabaseConnectSrc()} ws: wss:` : supabaseConnectSrc();
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "object-src 'none'",
    "frame-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `connect-src ${connect}`,
  ].join("; ");
}

/** Headers that are safe to send from next.config (not per-request). */
export const STATIC_SECURITY_HEADERS: { key: string; value: string }[] = [
  { key: "Referrer-Policy", value: "no-referrer" },
  {
    key: "Permissions-Policy",
    value: "microphone=(self), camera=(), display-capture=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
];
