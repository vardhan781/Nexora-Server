import mongoose from "mongoose";
import { DateTime } from "luxon";

import Timesheet from "../models/timesheetModel.js";
import TimesheetEntry from "../models/timesheetEntryModel.js";
import Employee from "../models/employeeModel.js";
import Task from "../models/taskModel.js";
import TaskStatus from "../models/taskStatusModel.js";
import Attendance from "../models/attendanceModel.js";
import Designation from "../models/designationModel.js";
import Department from "../models/departmentModel.js";

import {
  APP_TIMEZONE,
  now,
  getMonthStart,
  getMonthEnd,
  startOfGivenDay,
} from "../utils/dateUtils.js";

const getEmployee = async (userId) => {
  const employee = await Employee.findOne({
    user: userId,
    isActive: true,
  }).populate("shift");

  if (!employee) {
    throw new Error("Employee not found.");
  }

  return employee;
};

const validateMonth = (month, year) => {
  month = Number(month);
  year = Number(year);

  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(year) ||
    year < 2000
  ) {
    throw new Error("Invalid month or year.");
  }

  const selectedMonth = DateTime.fromObject(
    { year, month, day: 1 },
    { zone: APP_TIMEZONE },
  );

  if (!selectedMonth.isValid || selectedMonth > now().startOf("month")) {
    throw new Error("Future timesheets are not allowed.");
  }

  return { month, year };
};

const getTimesheet = async (employeeId, month, year) => {
  let timesheet = await Timesheet.findOneAndUpdate(
    {
      employee: employeeId,
      month,
      year,
    },
    {
      $setOnInsert: {
        employee: employeeId,
        month,
        year,
        totalMinutes: 0,
        status: "DRAFT",
      },
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    },
  );

  return timesheet;
};

const getNormalizedDate = (date) => {
  if (!date) {
    throw new Error("Date is required.");
  }

  const parsedDate =
    date instanceof Date
      ? DateTime.fromJSDate(date, { zone: APP_TIMEZONE })
      : DateTime.fromISO(String(date), { zone: APP_TIMEZONE });

  if (!parsedDate.isValid) {
    throw new Error("Invalid date.");
  }

  return parsedDate.startOf("day").toJSDate();
};

const ALLOWED_TIMESHEET_STATUSES = ["PRESENT", "HALF_DAY", "W_F_H", "LATE"];

const validateAttendanceForEntry = async (employeeId, date) => {
  const normalizedDate = getNormalizedDate(date);

  const nextDate = DateTime.fromJSDate(normalizedDate, {
    zone: APP_TIMEZONE,
  })
    .plus({ days: 1 })
    .toJSDate();

  const attendance = await Attendance.findOne({
    employee: employeeId,
    attendanceDate: {
      $gte: normalizedDate,
      $lt: nextDate,
    },
    isActive: true,
  }).populate("attendanceStatus", "name code");

  if (!attendance) {
    throw new Error(
      "Attendance record not found for this date. Timesheet entry is not allowed.",
    );
  }

  const statusCode = attendance.attendanceStatus?.code;

  if (!ALLOWED_TIMESHEET_STATUSES.includes(statusCode)) {
    throw new Error(
      `Timesheet entries are not allowed on ${attendance.attendanceStatus?.name || "this day"}.`,
    );
  }

  return attendance;
};

const validateEntryDate = (date, month, year) => {
  const normalizedDate = getNormalizedDate(date);

  const entryDate = DateTime.fromJSDate(normalizedDate, {
    zone: APP_TIMEZONE,
  });

  if (entryDate.month !== month || entryDate.year !== year) {
    throw new Error("Entry date must belong to the selected timesheet month.");
  }

  if (entryDate > now().startOf("day")) {
    throw new Error("Future timesheet entries are not allowed.");
  }

  return normalizedDate;
};

const validateDuration = (durationMinutes) => {
  const duration = Number(durationMinutes);

  if (!Number.isInteger(duration) || duration <= 0) {
    throw new Error("Duration must be a positive number of minutes.");
  }

  return duration;
};

const validateDescription = (description = "") => {
  if (typeof description !== "string") {
    throw new Error("Description must be text.");
  }

  const value = description.trim();

  if (value.length > 2000) {
    throw new Error("Description cannot exceed 2000 characters.");
  }

  return value;
};

const ensureDraft = (timesheet) => {
  if (timesheet.status !== "DRAFT") {
    throw new Error("This timesheet has already been submitted and is locked.");
  }
};

const recalculateTotalMinutes = async (timesheetId) => {
  const result = await TimesheetEntry.aggregate([
    {
      $match: {
        timesheet: new mongoose.Types.ObjectId(timesheetId.toString()),
      },
    },
    {
      $group: {
        _id: null,
        totalMinutes: {
          $sum: "$durationMinutes",
        },
      },
    },
  ]);

  const totalMinutes = result[0]?.totalMinutes || 0;

  await Timesheet.findByIdAndUpdate(timesheetId, {
    totalMinutes,
  });

  return totalMinutes;
};

const validateTask = async (taskId, employeeId) => {
  if (!mongoose.isValidObjectId(taskId)) {
    throw new Error("Invalid task.");
  }

  const inProgressStatus = await TaskStatus.findOne({
    code: "IN_PROGRESS",
    isActive: true,
  });

  if (!inProgressStatus) {
    throw new Error("In Progress task status not found.");
  }

  const task = await Task.findOne({
    _id: taskId,
    assignedTo: employeeId,
    taskStatus: inProgressStatus._id,
    isActive: true,
  }).populate("taskStatus", "name code");

  if (!task) {
    throw new Error(
      "Task not found or task is not currently assigned to you as In Progress.",
    );
  }

  return task;
};

const handleDuplicateEntry = (error) => {
  if (error.code === 11000) {
    throw new Error(
      "An entry for this task already exists on this date. Please edit the existing entry.",
    );
  }

  throw error;
};

export const getMyTimesheetService = async (
  userId,
  requestedMonth,
  requestedYear,
) => {
  const employee = await getEmployee(userId);

  const currentDate = now();

  const { month, year } = validateMonth(
    requestedMonth || currentDate.month,
    requestedYear || currentDate.year,
  );

  const timesheet = await getTimesheet(employee._id, month, year);

  const startDate = getMonthStart(month, year);
  const endDate = getMonthEnd(month, year);

  const [entries, attendance] = await Promise.all([
    TimesheetEntry.find({
      timesheet: timesheet._id,
      employee: employee._id,
    })
      .populate({
        path: "task",
        select: "taskCode title description taskStatus isActive",
        populate: {
          path: "taskStatus",
          select: "name code",
        },
      })
      .sort({ date: 1, createdAt: 1 }),

    Attendance.find({
      employee: employee._id,
      attendanceDate: {
        $gte: startDate,
        $lte: endDate,
      },
      isActive: true,
    })
      .populate("attendanceStatus", "name code")
      .sort({ attendanceDate: 1 }),
  ]);

  return {
    timesheet,
    entries,
    attendance,
    summary: {
      totalMinutes: timesheet.totalMinutes,
      totalHours: Number((timesheet.totalMinutes / 60).toFixed(2)),
      totalEntries: entries.length,
      status: timesheet.status,
    },
  };
};

export const getMyTasksService = async (userId, startDate, endDate) => {
  const employee = await getEmployee(userId);

  if (!startDate || !endDate) {
    throw new Error("Week start date and end date are required.");
  }

  const weekStart = getNormalizedDate(startDate);

  const weekEnd = DateTime.fromISO(endDate, {
    zone: APP_TIMEZONE,
  })
    .endOf("day")
    .toJSDate();

  if (weekStart > weekEnd) {
    throw new Error("Invalid week date range.");
  }

  const inProgressStatus = await TaskStatus.findOne({
    code: "IN_PROGRESS",
    isActive: true,
  });

  if (!inProgressStatus) {
    throw new Error("IN_PROGRESS task status not found.");
  }

  const tasks = await Task.find({
    assignedTo: employee._id,
    isActive: true,
    taskStatus: inProgressStatus._id,
    startDate: { $lte: weekEnd },
    dueDate: { $gte: weekStart },
  })
    .populate("taskPriority")
    .populate("taskStatus")
    .sort({ startDate: 1 });

  return tasks;
};

export const addTimesheetEntryService = async (userId, data) => {
  const employee = await getEmployee(userId);

  const { month, year } = validateMonth(data.month, data.year);

  const timesheet = await getTimesheet(employee._id, month, year);

  ensureDraft(timesheet);

  const date = validateEntryDate(data.date, month, year);

  await validateAttendanceForEntry(employee._id, date);

  const task = await validateTask(data.task, employee._id);

  const durationMinutes = validateDuration(data.durationMinutes);

  const description = validateDescription(data.description);

  try {
    const entry = await TimesheetEntry.create({
      timesheet: timesheet._id,
      employee: employee._id,
      task: task._id,
      date,
      durationMinutes,
      description,
    });

    const totalMinutes = await recalculateTotalMinutes(timesheet._id);

    return {
      entry,
      totalMinutes,
    };
  } catch (error) {
    handleDuplicateEntry(error);
  }
};

export const updateTimesheetEntryService = async (userId, entryId, data) => {
  const employee = await getEmployee(userId);

  if (!mongoose.isValidObjectId(entryId)) {
    throw new Error("Invalid timesheet entry.");
  }

  const entry = await TimesheetEntry.findOne({
    _id: entryId,
    employee: employee._id,
  });

  if (!entry) {
    throw new Error("Timesheet entry not found.");
  }

  const timesheet = await Timesheet.findOne({
    _id: entry.timesheet,
    employee: employee._id,
  });

  if (!timesheet) {
    throw new Error("Timesheet not found.");
  }

  ensureDraft(timesheet);

  const updatedDate =
    data.date !== undefined
      ? validateEntryDate(data.date, timesheet.month, timesheet.year)
      : entry.date;

  await validateAttendanceForEntry(employee._id, updatedDate);

  if (data.date !== undefined) {
    entry.date = updatedDate;
  }

  if (data.durationMinutes !== undefined) {
    entry.durationMinutes = validateDuration(data.durationMinutes);
  }

  if (data.description !== undefined) {
    entry.description = validateDescription(data.description);
  }

  if (
    data.task !== undefined &&
    data.task.toString() !== entry.task.toString()
  ) {
    const task = await validateTask(data.task, employee._id);

    entry.task = task._id;
  }

  try {
    await entry.save();

    const totalMinutes = await recalculateTotalMinutes(timesheet._id);

    return {
      entry,
      totalMinutes,
    };
  } catch (error) {
    handleDuplicateEntry(error);
  }
};

export const deleteTimesheetEntryService = async (userId, entryId) => {
  const employee = await getEmployee(userId);

  if (!mongoose.isValidObjectId(entryId)) {
    throw new Error("Invalid timesheet entry.");
  }

  const entry = await TimesheetEntry.findOne({
    _id: entryId,
    employee: employee._id,
  });

  if (!entry) {
    throw new Error("Timesheet entry not found.");
  }

  const timesheet = await Timesheet.findOne({
    _id: entry.timesheet,
    employee: employee._id,
  });

  if (!timesheet) {
    throw new Error("Timesheet not found.");
  }

  ensureDraft(timesheet);

  await entry.deleteOne();

  const totalMinutes = await recalculateTotalMinutes(timesheet._id);

  return {
    message: "Timesheet entry deleted successfully.",
    totalMinutes,
  };
};

export const submitTimesheetService = async (
  userId,
  requestedMonth,
  requestedYear,
) => {
  const employee = await getEmployee(userId);

  const { month, year } = validateMonth(requestedMonth, requestedYear);

  const monthEnd = DateTime.fromObject(
    { year, month, day: 1 },
    { zone: APP_TIMEZONE },
  ).endOf("month");

  if (now() <= monthEnd) {
    throw new Error("You can submit your timesheet only after the month ends.");
  }

  const timesheet = await getTimesheet(employee._id, month, year);

  ensureDraft(timesheet);

  const startDate = getMonthStart(month, year);
  const endDate = getMonthEnd(month, year);

  const [attendance, entries] = await Promise.all([
    Attendance.find({
      employee: employee._id,
      attendanceDate: {
        $gte: startDate,
        $lte: endDate,
      },
      isActive: true,
    }).populate("attendanceStatus", "name code"),

    TimesheetEntry.find({
      timesheet: timesheet._id,
      employee: employee._id,
    }),
  ]);

  if (!attendance.length) {
    throw new Error(
      "No attendance records found for this month. Please contact your administrator.",
    );
  }

  const loggedMinutesByDate = new Map();

  for (const entry of entries) {
    const key = DateTime.fromJSDate(entry.date, {
      zone: APP_TIMEZONE,
    }).toISODate();

    loggedMinutesByDate.set(
      key,
      (loggedMinutesByDate.get(key) || 0) + entry.durationMinutes,
    );
  }

  const workingStatuses = ["PRESENT", "HALF_DAY", "W_F_H", "LATE"];

  const mismatches = [];

  const attendanceDateMap = new Set(
    attendance.map((record) =>
      DateTime.fromJSDate(record.attendanceDate, {
        zone: APP_TIMEZONE,
      }).toISODate(),
    ),
  );

  const firstDate = DateTime.max(
    DateTime.fromJSDate(employee.joiningDate, {
      zone: APP_TIMEZONE,
    }).startOf("day"),
    DateTime.fromJSDate(startDate, {
      zone: APP_TIMEZONE,
    }),
  );

  for (
    let current = firstDate;
    current <= monthEnd;
    current = current.plus({ days: 1 })
  ) {
    const dateKey = current.toISODate();

    if (!attendanceDateMap.has(dateKey)) {
      mismatches.push({
        date: dateKey,
        reason: "Attendance record not generated.",
      });
    }
  }

  for (const record of attendance) {
    const dateKey = DateTime.fromJSDate(record.attendanceDate, {
      zone: APP_TIMEZONE,
    }).toISODate();

    const statusCode = record.attendanceStatus?.code;

    if (!workingStatuses.includes(statusCode)) {
      continue;
    }

    const attendanceMinutes = Math.round((record.totalHours || 0) * 60);

    const loggedMinutes = loggedMinutesByDate.get(dateKey) || 0;

    if (
      (record.checkInTime && !record.checkOutTime) ||
      attendanceMinutes !== loggedMinutes
    ) {
      mismatches.push({
        date: dateKey,
        attendanceStatus: statusCode,
        attendanceMinutes,
        loggedMinutes,
        differenceMinutes: attendanceMinutes - loggedMinutes,
        reason:
          record.checkInTime && !record.checkOutTime
            ? "Attendance checkout is incomplete."
            : "Logged hours do not match attendance hours.",
      });
    }
  }

  if (mismatches.length) {
    throw new Error(
      JSON.stringify({
        message:
          "Timesheet submission failed. Please correct the following dates.",
        mismatches,
      }),
    );
  }

  const totalMinutes = await recalculateTotalMinutes(timesheet._id);

  timesheet.totalMinutes = totalMinutes;
  timesheet.status = "SUBMITTED";
  timesheet.submittedAt = now().toJSDate();

  await timesheet.save();

  return {
    message: "Monthly timesheet submitted successfully.",
    timesheet,
    summary: {
      totalMinutes,
      totalHours: Number((totalMinutes / 60).toFixed(2)),
      totalEntries: entries.length,
    },
  };
};

export const getTeamTimesheetsService = async (
  userId,
  requestedMonth,
  requestedYear,
) => {
  const manager = await getEmployee(userId);

  const currentDate = now();

  const { month, year } = validateMonth(
    requestedMonth || currentDate.month,
    requestedYear || currentDate.year,
  );

  const employees = await Employee.find({
    reportingManager: manager._id,
    isActive: true,
  })
    .select(
      "employeeCode firstName lastName email designation department profilePicture",
    )
    .populate("designation", "name")
    .populate("department", "name")
    .sort({ firstName: 1 });

  if (!employees.length) {
    return {
      month,
      year,
      employees: [],
      summary: {
        totalEmployees: 0,
        submitted: 0,
        draft: 0,
        notStarted: 0,
      },
    };
  }

  const employeeIds = employees.map((employee) => employee._id);

  const timesheets = await Timesheet.find({
    employee: { $in: employeeIds },
    month,
    year,
  }).select("employee month year totalMinutes status submittedAt");

  const timesheetMap = new Map(
    timesheets.map((timesheet) => [timesheet.employee.toString(), timesheet]),
  );

  const team = employees.map((employee) => {
    const timesheet = timesheetMap.get(employee._id.toString());

    const totalMinutes = timesheet?.totalMinutes || 0;

    return {
      employee,
      timesheet: timesheet || null,
      status: timesheet?.status || "NOT_STARTED",
      totalMinutes,
      totalHours: Number((totalMinutes / 60).toFixed(2)),
      submittedAt: timesheet?.submittedAt || null,
    };
  });

  return {
    month,
    year,
    employees: team,
    summary: {
      totalEmployees: team.length,
      submitted: team.filter((item) => item.status === "SUBMITTED").length,
      draft: team.filter((item) => item.status === "DRAFT").length,
      notStarted: team.filter((item) => item.status === "NOT_STARTED").length,
    },
  };
};

export const getTeamMemberTimesheetService = async (
  userId,
  employeeId,
  requestedMonth,
  requestedYear,
) => {
  const manager = await getEmployee(userId);

  if (!mongoose.isValidObjectId(employeeId)) {
    throw new Error("Invalid employee.");
  }

  const currentDate = now();

  const { month, year } = validateMonth(
    requestedMonth || currentDate.month,
    requestedYear || currentDate.year,
  );

  const employee = await Employee.findOne({
    _id: employeeId,
    reportingManager: manager._id,
    isActive: true,
  })
    .select(
      "employeeCode firstName lastName email designation department profilePicture joiningDate",
    )
    .populate("designation", "name")
    .populate("department", "name");

  if (!employee) {
    throw new Error(
      "Employee not found or you are not authorized to view this employee's timesheet.",
    );
  }

  const timesheet = await Timesheet.findOne({
    employee: employee._id,
    month,
    year,
  });

  if (!timesheet) {
    return {
      employee,
      timesheet: null,
      entries: [],
      attendance: [],
      summary: {
        month,
        year,
        status: "NOT_STARTED",
        totalMinutes: 0,
        totalHours: 0,
        totalEntries: 0,
      },
    };
  }

  const startDate = getMonthStart(month, year);
  const endDate = getMonthEnd(month, year);

  const [entries, attendance] = await Promise.all([
    TimesheetEntry.find({
      timesheet: timesheet._id,
      employee: employee._id,
    })
      .populate({
        path: "task",
        select: "taskCode title description taskStatus isActive",
        populate: {
          path: "taskStatus",
          select: "name code",
        },
      })
      .sort({ date: 1, createdAt: 1 }),

    Attendance.find({
      employee: employee._id,
      attendanceDate: {
        $gte: startDate,
        $lte: endDate,
      },
      isActive: true,
    })
      .populate("attendanceStatus", "name code")
      .sort({ attendanceDate: 1 }),
  ]);

  const totalMinutes = timesheet.totalMinutes || 0;

  return {
    employee,
    timesheet,
    entries,
    attendance,
    summary: {
      month,
      year,
      status: timesheet.status,
      totalMinutes,
      totalHours: Number((totalMinutes / 60).toFixed(2)),
      totalEntries: entries.length,
      submittedAt: timesheet.submittedAt || null,
    },
  };
};
