import AttendanceScheduler from "../models/attendanceSchedulerModel.js";
import { runAttendanceSchedulerService } from "./attendanceService.js";
import { now, getPendingAttendanceDates } from "../utils/dateUtils.js";

const SCHEDULER_KEY = "ATTENDANCE_SCHEDULER";

export const runAttendanceRecoveryService = async () => {
  const initialBaseline = now().minus({ days: 2 }).startOf("day").toJSDate();

  let scheduler = await AttendanceScheduler.findOne({
    key: SCHEDULER_KEY,
  });

  if (!scheduler) {
    scheduler = await AttendanceScheduler.create({
      key: SCHEDULER_KEY,
      lastProcessedDate: initialBaseline,
    });
  }

  if (!scheduler.lastProcessedDate) {
    scheduler.lastProcessedDate = initialBaseline;
    await scheduler.save();
  }

  const pendingDates = getPendingAttendanceDates(scheduler.lastProcessedDate);

  for (const date of pendingDates) {
    const result = await runAttendanceSchedulerService(date);

    if (result.failed > 0) {
      throw new Error(`Attendance recovery failed for ${date.toISOString()}`);
    }

    scheduler.lastProcessedDate = date;
    await scheduler.save();
  }

  return {
    processedDates: pendingDates.length,
    lastProcessedDate: scheduler.lastProcessedDate,
  };
};
