import { base64ToBytes, bytesToBase64 } from "./bytes";
import { wrapOtsProof } from "./ots";
import { rfc3161StatusGranted } from "./rfc3161";
import type { TimestampMethod, TimestampProof } from "./types";

const DEFAULT_OTS_CALENDARS = [
  "https://alice.btc.calendar.opentimestamps.org",
  "https://bob.btc.calendar.opentimestamps.org",
  "https://finney.calendar.eternitywall.com",
];

export function calendarUrls(): string[] {
  const fromEnv = process.env.OTS_CALENDAR_URLS;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return DEFAULT_OTS_CALENDARS;
}

export async function stampViaOpenTimestamps(
  hashHex: string,
  auth?: { accessToken?: string | null },
): Promise<TimestampProof> {
  const response = await fetch("/api/stamp", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(auth?.accessToken ? { Authorization: `Bearer ${auth.accessToken}` } : {}),
    },
    body: JSON.stringify({
      hash: hashHex,
      method: "opentimestamps",
    }),
  });
  if (!response.ok) {
    return {
      status: "failed",
      method: "opentimestamps",
      error: "Independent timestamp failed",
    };
  }
  const data = (await response.json()) as { proofBase64: string };
  const wrapped = wrapOtsProof(hashHex, base64ToBytes(data.proofBase64));
  return {
    status: "submitted",
    method: "opentimestamps",
    proofBase64: bytesToBase64(wrapped),
    submittedAt: new Date().toISOString(),
  };
}

export async function stampViaRfc3161(
  hashHex: string,
  auth?: { accessToken?: string | null },
): Promise<TimestampProof> {
  const response = await fetch("/api/stamp", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(auth?.accessToken ? { Authorization: `Bearer ${auth.accessToken}` } : {}),
    },
    body: JSON.stringify({
      hash: hashHex,
      method: "rfc3161",
    }),
  });
  if (!response.ok) {
    return {
      status: "failed",
      method: "rfc3161",
      error: "Independent timestamp failed",
    };
  }
  const data = (await response.json()) as { proofBase64: string };
  const proof = base64ToBytes(data.proofBase64);
  const granted = rfc3161StatusGranted(proof);
  return {
    status: granted ? "submitted" : "failed",
    method: "rfc3161",
    proofBase64: data.proofBase64,
    submittedAt: new Date().toISOString(),
    error: granted ? undefined : "Independent timestamp failed",
  };
}

export async function stampHash(
  hashHex: string,
  preferred: TimestampMethod = "opentimestamps",
  auth?: { accessToken?: string | null },
): Promise<TimestampProof> {
  try {
    if (preferred === "rfc3161") {
      const rfc = await stampViaRfc3161(hashHex, auth);
      if (rfc.status !== "failed") {
        return rfc;
      }
      return stampViaOpenTimestamps(hashHex, auth);
    }
    const ots = await stampViaOpenTimestamps(hashHex, auth);
    if (ots.status !== "failed") {
      return ots;
    }
    return stampViaRfc3161(hashHex, auth);
  } catch {
    return {
      status: "pending",
      error: "Offline or stamp failed",
    };
  }
}
