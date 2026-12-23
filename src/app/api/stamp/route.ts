import { bytesToBase64, hexToBytes } from "@/lib/bytes";
import { wrapOtsProof } from "@/lib/ots";
import { clientIp, rateLimitAllow } from "@/lib/rate-limit";
import { buildTimeStampQuery } from "@/lib/rfc3161";
import { supabaseSessionVerifier, type SessionVerifier } from "@/lib/session";
import { publicSupabaseConfig, serverSupabaseConfig } from "@/lib/supabase/env";
import { fetchTimeout, genericErrorResponse } from "@/lib/sync-auth";
import { calendarUrls } from "@/lib/timestamps";

export const runtime = "nodejs";

interface StampBody {
  hash?: string;
  method?: "opentimestamps" | "rfc3161";
  vaultId?: string;
}

export async function POST(request: Request) {
  return handleStamp(request);
}

export async function handleStamp(
  request: Request,
  deps: {
    session?: SessionVerifier;
    fetchFn?: typeof fetch;
  } = {},
): Promise<Response> {
  const ip = clientIp(request);
  if (!rateLimitAllow(`stamp:${ip}`)) {
    return genericErrorResponse(429);
  }

  let body: StampBody;
  try {
    body = (await request.json()) as StampBody;
  } catch {
    return genericErrorResponse(400);
  }

  const hash = body.hash?.trim().toLowerCase();
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) {
    return genericErrorResponse(400);
  }

  const fetchFn = deps.fetchFn ?? fetch;

  try {
    const authCfg = stampAuthConfig();
    if (authCfg) {
      const session =
        deps.session ?? supabaseSessionVerifier({ url: authCfg.url, apikey: authCfg.apikey }, fetchFn);
      const userId = await session.getUserId(request);
      if (!userId) {
        return genericErrorResponse(401);
      }
    }
    if (body.method === "rfc3161") {
      return await stampRfc3161(hash, fetchFn);
    }
    return await stampOts(hash, fetchFn);
  } catch {
    return genericErrorResponse(502);
  }
}

function stampAuthConfig(): { url: string; apikey: string } | null {
  const publicCfg = publicSupabaseConfig();
  if (publicCfg) {
    return { url: publicCfg.url, apikey: publicCfg.publishableKey };
  }
  const serverCfg = serverSupabaseConfig();
  if (serverCfg) {
    return { url: serverCfg.url, apikey: serverCfg.secretKey };
  }
  return null;
}

async function stampOts(hash: string, fetchFn: typeof fetch) {
  const digest = hexToBytes(hash);
  for (const base of calendarUrls()) {
    try {
      const url = `${base.replace(/\/$/, "")}/digest`;
      const response = await fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: Buffer.from(digest),
        signal: fetchTimeout(),
      });
      if (!response.ok) {
        continue;
      }
      const proof = wrapOtsProof(hash, new Uint8Array(await response.arrayBuffer()));
      return Response.json({
        method: "opentimestamps",
        proofBase64: bytesToBase64(proof),
      });
    } catch {
      continue;
    }
  }
  return genericErrorResponse(502);
}

async function stampRfc3161(hash: string, fetchFn: typeof fetch) {
  const tsa = process.env.RFC3161_TSA_URL?.trim();
  if (!tsa) {
    return genericErrorResponse(501);
  }
  const nonce = crypto.getRandomValues(new Uint8Array(8));
  const query = buildTimeStampQuery(hash, nonce);
  const response = await fetchFn(tsa, {
    method: "POST",
    headers: { "Content-Type": "application/timestamp-query" },
    body: Buffer.from(query),
    signal: fetchTimeout(),
  });
  if (!response.ok) {
    return genericErrorResponse(502);
  }
  const proof = new Uint8Array(await response.arrayBuffer());
  return Response.json({
    method: "rfc3161",
    proofBase64: bytesToBase64(proof),
  });
}
