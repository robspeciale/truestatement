/**
 * Clear the local session even if the remote sign-out call fails.
 * VaultProvider locks on signed-out, so this must always run.
 */
export async function signOutAndClear(
  remoteSignOut: () => Promise<unknown>,
  clearLocalSession: () => void,
): Promise<void> {
  try {
    await remoteSignOut();
  } finally {
    clearLocalSession();
  }
}
