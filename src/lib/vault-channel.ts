const CHANNEL = "truestatement-vault";
const STORAGE_KEY = "ts-vault-present";

/** Tell other tabs a local vault now exists so they leave the setup screen. */
export function notifyVaultPresent(): void {
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel(CHANNEL);
      channel.postMessage({ type: "vault-present" });
      channel.close();
    } catch {
      // BroadcastChannel can be missing or blocked.
    }
  }
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      // Private mode or SSR.
    }
  }
}

export function subscribeVaultPresent(onPresent: () => void): () => void {
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(CHANNEL);
      channel.onmessage = () => onPresent();
    } catch {
      channel = null;
    }
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      onPresent();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    channel?.close();
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}
