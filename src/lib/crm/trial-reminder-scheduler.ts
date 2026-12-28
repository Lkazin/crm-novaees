import "server-only";
import { runTrialLifecycleRemindersWithLock } from "./lifecycle-notifications";

export function startTrialReminderScheduler(): void {
  if (process.env.NODE_ENV === "test" || process.env.NEXT_PHASE === "phase-production-build") return;

  const globalRef = globalThis as typeof globalThis & { __nwTrialRemindersStarted?: boolean };
  if (globalRef.__nwTrialRemindersStarted) return;
  globalRef.__nwTrialRemindersStarted = true;

  const INTERVAL_MS = 15 * 60 * 1000;
  setTimeout(() => {
    void runTrialLifecycleRemindersWithLock();
    setInterval(() => {
      void runTrialLifecycleRemindersWithLock();
    }, INTERVAL_MS).unref();
  }, 45_000).unref();
}
