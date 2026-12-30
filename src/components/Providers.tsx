"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "./AppShell";
import { AuthLoading } from "./AuthLoading";
import { AuthProvider } from "./AuthProvider";
import { LockScreen } from "./LockScreen";
import { RecoveryScreen } from "./RecoveryScreen";
import { RegisterSW } from "./RegisterSW";
import { ThemeProvider } from "./ThemeProvider";
import { VaultProvider } from "./VaultProvider";
import { useAuth } from "./AuthContext";
import { useVault } from "./VaultContext";

function Gate({ children }: { children: React.ReactNode }) {
  const { status, settings, error } = useVault();
  const auth = useAuth();
  const pathname = usePathname();
  const appearance = status === "unlocked" ? settings.appearance : undefined;
  if (status === "loading") {
    return (
      <ThemeProvider appearance={appearance}>
        <AuthLoading />
      </ThemeProvider>
    );
  }
  if (auth.status === "recovery" || (pathname.startsWith("/auth/update-password") && auth.status !== "signed-in")) {
    return (
      <ThemeProvider appearance={appearance}>
        <Suspense fallback={<AuthLoading />}>
          <RecoveryScreen />
        </Suspense>
      </ThemeProvider>
    );
  }
  if (pathname.startsWith("/auth/error")) {
    return <ThemeProvider appearance={appearance}>{children}</ThemeProvider>;
  }
  if (status === "setup" || status === "locked") {
    return (
      <ThemeProvider appearance={appearance}>
        <LockScreen />
      </ThemeProvider>
    );
  }
  return (
    <ThemeProvider appearance={appearance}>
      {error && (
        <p role="alert" className="px-gutter pt-3 text-center text-sm text-alert" data-testid="vault-error">
          {error}
        </p>
      )}
      <AppShell>{children}</AppShell>
    </ThemeProvider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <VaultProvider>
        <RegisterSW />
        <Gate>{children}</Gate>
      </VaultProvider>
    </AuthProvider>
  );
}
