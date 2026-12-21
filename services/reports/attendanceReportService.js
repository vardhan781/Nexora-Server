import { DateTime } from "luxon";

import Attendance from "../../models/attendanceModel.js";
import Employee from "../../models/employeeModel.js";
import { APP_TIMEZONE } from "../../utils/dateUtils.js";
import { getReportEmployeeScope } from "../../utils/getReportEmployeeScope.js";

const getDateRange = (date) => {
  const parsedDate = DateTime.fromISO(date, {
    zone: APP_TIMEZONE,
  });

  if (!parsedDate.isValid || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Invalid date. Use YYYY-MM-DD format.");
  }

  return {
    start: parsedDate.startOf("day").toJSDate(),
    end: parsedDate.endOf("day").toJSDate(),
  };
};

const getMonthRange = (month, year) => {
  const parsedMonth = Number(month);
  const parsedYear = Number(year);

  if (
    !Number.isInteger(parsedMonth) ||
    parsedMonth < 1 ||
    parsedMonth > 12 ||
    !Number.isInteger(parsedYear) ||
    parsedYear < 2000 ||
    parsedYear > 2100
  ) {
    throw new Error("Invalid month or year.");
  }

  const start = DateTime.fromObject(
    {
      year: parsedYear,
      month: parsedMonth,
      day: 1,
    },
    { zone: APP_TIMEZONE },
  );

  return {
    start: start.startOf("day").toJSDate(),
    end: start.endOf("month").toJSDate(),
  };
};

const getEmployeeName = (employee) => {
  if (!employee) return "Unknown Employee";

  return [employee.firstName, employee.middleName, employee.lastName]
    .filter(Boolean)
    .join(" ");
};

const getEmployeeDetails = (employee) => ({
  employeeId: employee?._id,
  employeeCode: employee?.employeeCode || "",
  employeeName: getEmployeeName(employee),
  department: employee?.department?.name || "",
  designation: employee?.designation?.name || "",
});

const getStatusCode = (attendance) =>
  attendance?.attendanceStatus?.code || "UNKNOWN";

const getStatusName = (attendance) =>
  attendance?.attendanceStatus?.name || "Unknown";

const getShiftExpectedEnd = (attendance) => {
  const shift = attendance?.shift || attendance?.employee?.shift;

  if (!shift?.startTime || !shift?.endTime) return null;

  const [startHour, startMinute] = shift.startTime.split(":").map(Number);
  const [endHour, endMinute] = shift.endTime.split(":").map(Number);

  if (
    [startHour, startMinute, endHour, endMinute].some(
      (value) => !Number.isInteger(value),
    ) ||
    startHour < 0 ||
    startHour > 23 ||
    endHour < 0 ||
    endHour > 23 ||
    startMinute < 0 ||
    startMinute > 59 ||
    endMinute < 0 ||
    endMinute > 59
  ) {
    return null;
  }

  const attendanceDay = DateTime.fromJSDate(attendance.attendanceDate, {
    zone: APP_TIMEZONE,
  }).startOf("day");

  let expectedEnd = attendanceDay.set({
    hour: endHour,
    minute: endMinute,
    second: 0,
    millisecond: 0,
  });

  const startMinutes = startHour * 60 + startMinute;
  const endMinutes = endHour * 60 + endMinute;

  if (shift.isNightShift && endMinutes <= startMinutes) {
    expectedEnd = expectedEnd.plus({ days: 1 });
  } else if (!shift.isNightShift && endMinutes <= startMinutes) {
    if (endHour < 12) {
      expectedEnd = expectedEnd.plus({ hours: 12 });
    } else {
      expectedEnd = expectedEnd.plus({ days: 1 });
    }
  }

  return expectedEnd;
};

const getEarlyCheckoutDetails = (attendance) => {
  if (!attendance?.checkOutTime) {
    return {
      isEarlyCheckout: false,
      earlyCheckoutMinutes: 0,
    };
  }

  const expectedEnd = getShiftExpectedEnd(attendance);

  if (!expectedEnd) {
    return {
      isEarlyCheckout: false,
      earlyCheckoutMinutes: 0,
    };
  }

  const actualCheckout = DateTime.fromJSDate(attendance.checkOutTime, {
    zone: APP_TIMEZONE,
  });

  const difference = Math.floor(
    expectedEnd.diff(actualCheckout, "minutes").minutes,
  );

  return {
    isEarlyCheckout: difference > 0,
    earlyCheckoutMinutes: Math.max(0, difference),
  };
};

const getScopedEmployees = async (user) => {
  const employeeScope = await getReportEmployeeScope(user);

  return Employee.find({
    ...employeeScope,
    isActive: true,
  })
    .select(
      "_id employeeCode firstName middleName lastName department designation shift",
    )
    .populate("department", "name")
    .populate("designation", "name")
    .populate(
      "shift",
      "name code startTime endTime totalHours graceMinutes halfDayHours isNightShift",
    )
    .lean();
};

const getAttendanceRecords = async (employeeIds, start, end) => {
  if (!employeeIds.length) return [];

  return Attendance.find({
    employee: { $in: employeeIds },
    attendanceDate: {
      $gte: start,
      $lte: end,
    },
    isActive: true,
  })
    .populate("attendanceStatus", "name code")
    .populate(
      "shift",
      "name code startTime endTime totalHours graceMinutes halfDayHours isNightShift",
    )
    .populate({
      path: "employee",
      select:
        "employeeCode firstName middleName lastName department designation shift",
      populate: [
        { path: "department", select: "name" },
        { path: "designation", select: "name" },
        {
          path: "shift",
          select:
            "name code startTime endTime totalHours graceMinutes halfDayHours isNightShift",
        },
      ],
    })
    .sort({ attendanceDate: 1, createdAt: 1 })
    .lean();
};

export const getDailyAttendanceReportService = async (user, date) => {
  const { start, end } = getDateRange(date);

  const employees = await getScopedEmployees(user);

  const employeeIds = employees.map((employee) => employee._id);

  const attendanceRecords = await getAttendanceRecords(employeeIds, start, end);

  const attendanceMap = new Map();

  for (const attendance of attendanceRecords) {
    const employeeId = attendance.employee?._id?.toString();

    if (!employeeId) continue;

    if (!attendanceMap.has(employeeId)) {
      attendanceMap.set(employeeId, attendance);
    }
  }

  const rows = employees.map((employee) => {
    const attendance = attendanceMap.get(employee._id.toString());

    if (!attendance) {
      return {
        ...getEmployeeDetails(employee),
        attendanceId: null,
        attendanceStatus: "Not Marked",
        statusCode: "NOT_MARKED",
        checkInTime: null,
        checkOutTime: null,
        totalHours: 0,
        lateMinutes: 0,
        overtimeHours: 0,
        isLate: false,
        isEarlyCheckout: false,
        earlyCheckoutMinutes: 0,
        remarks: "",
      };
    }

    const lateMinutes = attendance.lateMinutes || 0;
    const earlyCheckout = getEarlyCheckoutDetails(attendance);

    return {
      ...getEmployeeDetails(employee),
      attendanceId: attendance._id,
      attendanceStatus: getStatusName(attendance),
      statusCode: getStatusCode(attendance),
      checkInTime: attendance.checkInTime,
      checkOutTime: attendance.checkOutTime,
      totalHours: attendance.totalHours || 0,
      lateMinutes,
      overtimeHours: attendance.overtimeHours || 0,
      isLate: lateMinutes > 0,
      ...earlyCheckout,
      remarks: attendance.remarks || "",
    };
  });

  return {
    date,
    totalEmployees: rows.length,
    markedEmployees: rows.filter((row) => row.statusCode !== "NOT_MARKED")
      .length,
    notMarkedEmployees: rows.filter((row) => row.statusCode === "NOT_MARKED")
      .length,
    rows,
  };
};

export const getMonthlyAttendanceSummaryService = async (user, month, year) => {
  const { start, end } = getMonthRange(month, year);

  const employees = await getScopedEmployees(user);

  const employeeIds = employees.map((employee) => employee._id);

  const attendanceRecords = await getAttendanceRecords(employeeIds, start, end);

  const attendanceMap = new Map();

  for (const attendance of attendanceRecords) {
    const employeeId = attendance.employee?._id?.toString();

    if (!employeeId) continue;

    if (!attendanceMap.has(employeeId)) {
      attendanceMap.set(employeeId, []);
    }

    attendanceMap.get(employeeId).push(attendance);
  }

  const rows = employees.map((employee) => {
    const records = attendanceMap.get(employee._id.toString()) || [];

    const summary = {
      ...getEmployeeDetails(employee),
      totalRecordedDays: records.length,
      presentDays: 0,
      halfDays: 0,
      absentDays: 0,
      leaveDays: 0,
      holidayDays: 0,
      weeklyOffDays: 0,
      workFromHomeDays: 0,
      lateDays: 0,
      earlyCheckoutDays: 0,
      totalHours: 0,
      overtimeHours: 0,
      totalLateMinutes: 0,
      totalEarlyCheckoutMinutes: 0,
    };

    for (const attendance of records) {
      const statusCode = getStatusCode(attendance);
      const lateMinutes = attendance.lateMinutes || 0;
      const earlyCheckout = getEarlyCheckoutDetails(attendance);

      switch (statusCode) {
        case "PRESENT":
        case "LATE":
          summary.presentDays += 1;
          break;

        case "HALF_DAY":
          summary.halfDays += 1;
          break;

        case "ABSENT":
          summary.absentDays += 1;
          break;

        case "LEAVE":
          summary.leaveDays += 1;
          break;

        case "HOLIDAY":
          summary.holidayDays += 1;
          break;

        case "WEEKLY_OFF":
          summary.weeklyOffDays += 1;
          break;

        case "W_F_H":
          summary.workFromHomeDays += 1;
          break;

        default:
          break;
      }

      if (lateMinutes > 0) {
        summary.lateDays += 1;
        summary.totalLateMinutes += lateMinutes;
      }

      if (earlyCheckout.isEarlyCheckout) {
        summary.earlyCheckoutDays += 1;
        summary.totalEarlyCheckoutMinutes += earlyCheckout.earlyCheckoutMinutes;
      }

      summary.totalHours += attendance.totalHours || 0;
      summary.overtimeHours += attendance.overtimeHours || 0;
    }

    summary.totalHours = Number(summary.totalHours.toFixed(2));
    summary.overtimeHours = Number(summary.overtimeHours.toFixed(2));

    return summary;
  });

  return {
    month: Number(month),
    year: Number(year),
    totalEmployees: rows.length,
    rows,
  };
};

export const getLateEarlyAttendanceReportService = async (
  user,
  month,
  year,
) => {
  const { start, end } = getMonthRange(month, year);

  const employees = await getScopedEmployees(user);

  const employeeIds = employees.map((employee) => employee._id);

  const attendanceRecords = await getAttendanceRecords(employeeIds, start, end);

  const rows = attendanceRecords
    .map((attendance) => {
      const employee = attendance.employee;

      const lateMinutes = attendance.lateMinutes || 0;
      const earlyCheckout = getEarlyCheckoutDetails(attendance);

      return {
        attendanceId: attendance._id,
        ...getEmployeeDetails(employee),
        attendanceDate: attendance.attendanceDate,
        attendanceStatus: getStatusName(attendance),
        statusCode: getStatusCode(attendance),
        checkInTime: attendance.checkInTime,
        checkOutTime: attendance.checkOutTime,
        lateMinutes,
        isLate: lateMinutes > 0,
        isEarlyCheckout: earlyCheckout.isEarlyCheckout,
        earlyCheckoutMinutes: earlyCheckout.earlyCheckoutMinutes,
        totalHours: attendance.totalHours || 0,
        shiftName: attendance.shift?.name || employee?.shift?.name || "",
      };
    })
    .filter((row) => row.isLate || row.isEarlyCheckout);

  return {
    month: Number(month),
    year: Number(year),
    totalRecords: rows.length,
    lateRecords: rows.filter((row) => row.isLate).length,
    earlyCheckoutRecords: rows.filter((row) => row.isEarlyCheckout).length,
    rows,
  };
};
