/**
 * Cancels an in-flight first-time setup if the user signs out before it opens.
 * Create/restore still writes IndexedDB; callers must not publish/unlock after cancel.
 */
export function createSetupGate() {
  let generation = 0;
  return {
    token() {
      return generation;
    },
    cancel() {
      generation += 1;
    },
    isLive(token: number) {
      return token === generation;
    },
  };
}

export type SetupGate = ReturnType<typeof createSetupGate>;
