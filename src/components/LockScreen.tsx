"use client";

import { useState } from "react";
import {
  CLOUD_COPY_CHECK_FAILED,
  CONFIG_LOAD_FAILED,
  CONTINUE_OFFLINE,
  CREATE_VAULT_LOCAL_HINT,
  CREATE_VAULT_SIGNED_IN_HINT,
  FILE_BACKUP_SETUP_HINT,
  SIGNED_OUT_HINT,
} from "@/lib/auth-messages";
import { LOCK_SEAL_HASH } from "@/lib/lock-seal";
import { resolveSetupScreen } from "@/lib/setup-view";
import { AccountForms } from "./AccountForms";
import { AuthLoading } from "./AuthLoading";
import { CloudRestore } from "./CloudRestore";
import { CreateVaultForm } from "./CreateVaultForm";
import { SetupFileRestore } from "./SetupFileRestore";
import { useAuth } from "./AuthContext";
import { useVault } from "./VaultContext";
import { Button } from "./ts/Button";
import { PassphraseLock } from "./ts/PassphraseLock";
import { SealEmblem } from "./ts/SealEmblem";

function SetupFrame({
  subtitle,
  children,
  compactSeal = false,
}: {
  subtitle: string;
  children: React.ReactNode;
  compactSeal?: boolean;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-7 py-10">
      <div className="flex flex-col items-center text-center">
        <SealEmblem
          hash={LOCK_SEAL_HASH}
          label="TrueStatement"
          size={compactSeal ? 96 : 164}
          className="drop-shadow-[0_12px_18px_rgba(110,26,39,0.28)]"
        />
        <h1 className="record-text mt-6 text-display font-semibold text-ink">TrueStatement</h1>
        <p className="mt-2 max-w-[34ch] text-base text-ink-2">{subtitle}</p>
      </div>
      <div className="mt-8 flex flex-col gap-3">{children}</div>
    </main>
  );
}

function SignedInFooter({ email, onSignOut }: { email?: string; onSignOut: () => void }) {
  return (
    <div className="flex flex-col gap-2">
      {email && (
        <p className="text-center text-sm text-ink-2" data-testid="signed-in-email">
          Signed in as {email}
        </p>
      )}
      <Button type="button" variant="secondary" data-testid="account-signout" onClick={onSignOut}>
        Sign out
      </Button>
    </div>
  );
}

export function LockScreen() {
  const { status, unlock, error, cloudCopy, retryCloudCopy } = useVault();
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [restoreFile, setRestoreFile] = useState(false);

  async function onUnlock(value: string) {
    setLocalError(null);
    if (value.length < 8) {
      setLocalError("Use at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      await unlock(value);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not unlock");
    } finally {
      setBusy(false);
    }
  }

  if (status !== "setup") {
    return (
      <PassphraseLock
        headHash={LOCK_SEAL_HASH}
        error={localError || error || undefined}
        busy={busy}
        onUnlock={(value) => void onUnlock(value)}
        className="mx-auto max-w-md"
      />
    );
  }

  const screen = resolveSetupScreen({
    authStatus: auth.status,
    cloudCopy,
    email: auth.user?.email,
  });

  if (screen.kind === "loading") {
    return <AuthLoading />;
  }

  if (screen.kind === "config-error") {
    return (
      <SetupFrame subtitle={CONFIG_LOAD_FAILED} compactSeal>
        <Button type="button" data-testid="retry-public-config" onClick={() => auth.retryConfig()}>
          Retry
        </Button>
        <Button
          type="button"
          variant="secondary"
          data-testid="continue-offline"
          onClick={() => auth.continueOffline()}
        >
          {CONTINUE_OFFLINE}
        </Button>
      </SetupFrame>
    );
  }

  if (screen.kind === "account") {
    return (
      <SetupFrame subtitle={SIGNED_OUT_HINT} compactSeal>
        <AccountForms compact />
      </SetupFrame>
    );
  }

  if (screen.kind === "restore") {
    return (
      <SetupFrame subtitle="Enter your vault passphrase to download and unlock your encrypted copy." compactSeal>
        <CloudRestore />
        <SignedInFooter email={screen.email} onSignOut={() => void auth.signOut()} />
      </SetupFrame>
    );
  }

  if (screen.kind === "cloud-error") {
    return (
      <SetupFrame subtitle={CLOUD_COPY_CHECK_FAILED} compactSeal>
        <Button type="button" data-testid="retry-cloud-copy" onClick={retryCloudCopy}>
          Try again
        </Button>
        <SignedInFooter email={screen.email} onSignOut={() => void auth.signOut()} />
      </SetupFrame>
    );
  }

  if (screen.kind === "create-vault") {
    return (
      <SetupFrame
        subtitle={
          restoreFile && screen.signedIn
            ? FILE_BACKUP_SETUP_HINT
            : restoreFile
              ? "Open an encrypted backup file with your vault passphrase."
              : screen.signedIn
                ? CREATE_VAULT_SIGNED_IN_HINT
                : CREATE_VAULT_LOCAL_HINT
        }
      >
        {restoreFile ? (
          <SetupFileRestore onBack={() => setRestoreFile(false)} />
        ) : (
          <>
            <CreateVaultForm />
            <Button
              type="button"
              variant="secondary"
              data-testid="setup-file-restore-toggle"
              onClick={() => setRestoreFile(true)}
            >
              Restore from file backup
            </Button>
          </>
        )}
        {screen.signedIn ? (
          <SignedInFooter email={screen.email} onSignOut={() => void auth.signOut()} />
        ) : (
          <p className="mt-2 text-center text-sm text-ink-2">
            TrueStatement keeps a private record. It is not legal advice and does not replace a lawyer.
          </p>
        )}
      </SetupFrame>
    );
  }

  const _exhaustive: never = screen;
  return _exhaustive;
}
