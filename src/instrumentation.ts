export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startTrialReminderScheduler } = await import("./lib/crm/trial-reminder-scheduler");
    startTrialReminderScheduler();
  }
}
