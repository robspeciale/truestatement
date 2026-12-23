"use client";

import { LOCK_SEAL_HASH } from "@/lib/lock-seal";
import { SealEmblem } from "./ts/SealEmblem";

export function AuthLoading({ message = "Loading…" }: { message?: string }) {
  return (
    <main
      className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-7 text-center"
      data-testid="auth-loading"
    >
      <SealEmblem
        hash={LOCK_SEAL_HASH}
        label="TrueStatement"
        size={120}
        className="drop-shadow-[0_12px_18px_rgba(110,26,39,0.28)]"
      />
      <p className="mt-6 text-sm text-ink-2">{message}</p>
    </main>
  );
}
