import Attendance from "../models/attendanceModel.js";
import AttendanceStatus from "../models/attendanceStatusModel.js";
import Holiday from "../models/holidayModel.js";
import LeaveRequest from "../models/leaveRequestModel.js";
import RequestStatus from "../models/requestStatusModel.js";
import { createAttendance } from "./createAttendance.js";
import { endOfGivenDay, getWeekdayCode, startOfGivenDay } from "./dateUtils.js";
import { isSandwichLeaveApplicable } from "./isSandwichLeaveApplicable.js";

export const processEmployeeAttendance = async (employee, date) => {
  const startOfDay = startOfGivenDay(date);
  const endOfDay = endOfGivenDay(date);

  const existingAttendance = await Attendance.findOne({
    employee: employee._id,
    attendanceDate: {
      $gte: startOfDay,
      $lte: endOfDay,
    },
    isActive: true,
  });

  if (existingAttendance) {
    if (existingAttendance.checkInTime && !existingAttendance.checkOutTime) {
      if (!employee.shift) return null;

      const isHalfDay = existingAttendance.lateMinutes >= 120;

      const durationHours = isHalfDay
        ? employee.shift.halfDayHours
        : employee.shift.totalHours;

      if (!durationHours || durationHours <= 0) return null;

      const checkOutTime = new Date(
        new Date(existingAttendance.checkInTime).getTime() +
          durationHours * 60 * 60 * 1000,
      );

      const [presentStatus, halfDayStatus] = await Promise.all([
        AttendanceStatus.findOne({ code: "PRESENT", isActive: true }),
        AttendanceStatus.findOne({ code: "HALF_DAY", isActive: true }),
      ]);

      if (!presentStatus || !halfDayStatus) return null;

      existingAttendance.checkOutTime = checkOutTime;
      existingAttendance.totalHours = durationHours;
      existingAttendance.overtimeHours = 0;
      existingAttendance.attendanceStatus = isHalfDay
        ? halfDayStatus._id
        : presentStatus._id;

      await existingAttendance.save();

      return isHalfDay ? "halfDay" : "present";
    }

    return null;
  }

  if (await isSandwichLeaveApplicable(employee, date)) {
    await createAttendance(employee, date, "LEAVE");
    return "leave";
  }

  const approvedStatus = await RequestStatus.findOne({
    code: "APPROVED",
    isActive: true,
  });

  const leaveRequest = await LeaveRequest.findOne({
    employee: employee._id,
    requestStatus: approvedStatus?._id,
    fromDate: { $lte: endOfDay },
    toDate: { $gte: startOfDay },
    isActive: true,
  });

  if (leaveRequest) {
    await createAttendance(employee, date, "LEAVE");
    return "leave";
  }

  const holiday = await Holiday.findOne({
    date: {
      $gte: startOfDay,
      $lte: endOfDay,
    },
    isActive: true,
  });

  if (holiday) {
    await createAttendance(employee, date, "HOLIDAY");
    return "holiday";
  }

  const dayCode = getWeekdayCode(date);

  if (employee.shift?.weeklyOffDays.includes(dayCode)) {
    await createAttendance(employee, date, "WEEKLY_OFF");
    return "weekOff";
  }

  await createAttendance(employee, date, "ABSENT");
  return "absent";
};
