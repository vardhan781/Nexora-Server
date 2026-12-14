import cron from "node-cron";
import { runAttendanceSchedulerService } from "../services/attendanceService.js";
import { runAttendanceRecoveryService } from "../services/attendanceRecoveryService.js";
import { startOfGivenDay } from "./dateUtils.js";

let isRunning = false;

const executeAttendance = async (date) => {
  if (isRunning) return;

  isRunning = true;

  try {
    const result = await runAttendanceSchedulerService(date);

    if (result.failed > 0) {
      throw new Error(`Attendance processing failed for ${date.toISOString()}`);
    }

    return result;
  } finally {
    isRunning = false;
  }
};

export const startAttendanceScheduler = async () => {
  await runAttendanceRecoveryService();

  cron.schedule(
    "5 0 * * *",
    async () => {
      if (isRunning) return;

      const yesterday = startOfGivenDay(
        new Date(Date.now() - 24 * 60 * 60 * 1000),
      );

      try {
        await executeAttendance(yesterday);
      } catch (error) {
        console.error("Attendance scheduler failed:", error);
      }
    },
    {
      timezone: "Asia/Kolkata",
    },
  );
};
