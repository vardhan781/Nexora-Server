import cron from "node-cron";
import { runAttendanceSchedulerService } from "../services/attendanceService.js";
import { startOfGivenDay } from "./dateUtils.js";

export const startAttendanceScheduler = () => {
  console.log("Registering attendance scheduler: 12:05 AM IST");

  cron.schedule(
    "5 0 * * *",
    async () => {
      const startedAt = new Date();

      console.log("\n==============================================");
      console.log("ATTENDANCE SCHEDULER STARTED");
      console.log("UTC:", startedAt.toISOString());
      console.log(
        "IST:",
        startedAt.toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
        }),
      );

      try {
        const yesterday = startOfGivenDay(
          new Date(Date.now() - 24 * 60 * 60 * 1000),
        );

        console.log("Processing attendance date:", yesterday.toISOString());

        const result = await runAttendanceSchedulerService(yesterday);

        console.log("ATTENDANCE SCHEDULER COMPLETED");
        console.log("Summary:", JSON.stringify(result, null, 2));
      } catch (error) {
        console.error("ATTENDANCE SCHEDULER FAILED:", error);
        console.error("Stack:", error.stack);
      } finally {
        const finishedAt = new Date();

        console.log(
          "Finished IST:",
          finishedAt.toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          }),
        );

        console.log(
          "Execution duration:",
          `${finishedAt.getTime() - startedAt.getTime()} ms`,
        );

        console.log("==============================================\n");
      }
    },
    {
      timezone: "Asia/Kolkata",
    },
  );
};
