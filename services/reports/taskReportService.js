import Task from "../../models/taskModel.js";
import TaskStatus from "../../models/taskStatusModel.js";
import TaskPriority from "../../models/taskPriorityModel.js";
import Timesheet from "../../models/timesheetModel.js";
import TimesheetEntry from "../../models/timesheetEntryModel.js";
import Employee from "../../models/employeeModel.js";

import { getReportEmployeeScope } from "../../utils/getReportEmployeeScope.js";
import { now, getMonthStart, getMonthEnd } from "../../utils/dateUtils.js";

const TASK_STATUS_CODES = [
  "PENDING",
  "IN_PROGRESS",
  "UNDER_REVIEW",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
];

const TIMESHEET_STATUSES = ["DRAFT", "SUBMITTED"];

const validatePeriod = (month, year) => {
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
    throw new Error("Please provide a valid month and year.");
  }

  return {
    month: parsedMonth,
    year: parsedYear,
    startDate: getMonthStart(parsedMonth, parsedYear),
    endDate: getMonthEnd(parsedMonth, parsedYear),
  };
};

const getScopedEmployees = async (user) => {
  const scope = await getReportEmployeeScope(user);

  return Employee.find({
    ...scope,
    isActive: true,
  })
    .select(
      "employeeCode firstName middleName lastName department designation reportingManager joiningDate",
    )
    .populate("department", "name code")
    .populate("designation", "name code")
    .populate("reportingManager", "employeeCode firstName lastName")
    .sort({ firstName: 1, lastName: 1 })
    .lean();
};

const getEmployeeName = (employee) => {
  if (!employee) return "Unknown Employee";

  return [employee.firstName, employee.middleName, employee.lastName]
    .filter(Boolean)
    .join(" ");
};

const getEmployeeDetails = (employee) => ({
  employeeId: employee?._id || null,
  employeeCode: employee?.employeeCode || "",
  employeeName: getEmployeeName(employee),
  department: employee?.department?.name || "",
  designation: employee?.designation?.name || "",
  reportingManager: employee?.reportingManager
    ? getEmployeeName(employee.reportingManager)
    : "",
});

const getStatusCode = (task) => task.taskStatus?.code || "UNKNOWN";

const getPriorityCode = (task) => task.taskPriority?.code || "UNKNOWN";

const isOverdue = (task, currentDate) => {
  const statusCode = getStatusCode(task);

  return (
    task.dueDate &&
    new Date(task.dueDate) < currentDate &&
    !["COMPLETED", "CANCELLED"].includes(statusCode)
  );
};

const getTaskDetails = (task) => ({
  taskId: task._id,
  taskCode: task.taskCode,
  title: task.title,
  description: task.description || "",
  assignedTo: task.assignedTo
    ? {
        employeeId: task.assignedTo._id,
        employeeCode: task.assignedTo.employeeCode || "",
        employeeName: getEmployeeName(task.assignedTo),
      }
    : null,
  assignedBy: task.assignedBy
    ? {
        employeeCode: task.assignedBy.employeeCode || "",
        employeeName: getEmployeeName(task.assignedBy),
      }
    : null,
  status: task.taskStatus?.name || "Unknown",
  statusCode: getStatusCode(task),
  priority: task.taskPriority?.name || "Unknown",
  priorityCode: getPriorityCode(task),
  startDate: task.startDate,
  dueDate: task.dueDate,
  completedAt: task.completedAt || null,
  isOverdue: Boolean(isOverdue(task, now().toJSDate())),
});

const getTaskQuery = (employeeIds, startDate, endDate) => ({
  assignedTo: { $in: employeeIds },
  isActive: true,
  startDate: {
    $gte: startDate,
    $lte: endDate,
  },
});

const getPopulatedTasks = (filter) =>
  Task.find(filter)
    .populate(
      "assignedTo",
      "employeeCode firstName middleName lastName department designation",
    )
    .populate("assignedBy", "employeeCode firstName middleName lastName")
    .populate("taskStatus", "name code")
    .populate("taskPriority", "name code")
    .sort({ startDate: -1, createdAt: -1 })
    .lean();

const getStatusCounts = (tasks) => {
  const counts = Object.fromEntries(TASK_STATUS_CODES.map((code) => [code, 0]));

  tasks.forEach((task) => {
    const code = getStatusCode(task);
    counts[code] = (counts[code] || 0) + 1;
  });

  return counts;
};

const getCompletionRate = (tasks) => {
  const eligibleTasks = tasks.filter(
    (task) => getStatusCode(task) !== "CANCELLED",
  );

  if (!eligibleTasks.length) return 0;

  const completed = eligibleTasks.filter(
    (task) => getStatusCode(task) === "COMPLETED",
  ).length;

  return Number(((completed / eligibleTasks.length) * 100).toFixed(2));
};

export const getEmployeeTaskPerformanceReport = async (
  user,
  requestedMonth,
  requestedYear,
) => {
  const { month, year, startDate, endDate } = validatePeriod(
    requestedMonth,
    requestedYear,
  );

  const employees = await getScopedEmployees(user);
  const employeeIds = employees.map((employee) => employee._id);

  if (!employeeIds.length) {
    return {
      month,
      year,
      summary: {
        totalEmployees: 0,
        totalTasks: 0,
        completedTasks: 0,
        pendingTasks: 0,
        overdueTasks: 0,
        completionRate: 0,
      },
      employees: [],
    };
  }

  const tasks = await getPopulatedTasks(
    getTaskQuery(employeeIds, startDate, endDate),
  );

  const currentDate = now().toJSDate();

  const employeeTaskMap = new Map();

  employees.forEach((employee) => {
    employeeTaskMap.set(employee._id.toString(), []);
  });

  tasks.forEach((task) => {
    const employeeId = task.assignedTo?._id?.toString();

    if (employeeTaskMap.has(employeeId)) {
      employeeTaskMap.get(employeeId).push(task);
    }
  });

  const rows = employees.map((employee) => {
    const employeeTasks = employeeTaskMap.get(employee._id.toString()) || [];

    const statusCounts = getStatusCounts(employeeTasks);

    return {
      ...getEmployeeDetails(employee),
      totalTasks: employeeTasks.length,
      completedTasks: statusCounts.COMPLETED || 0,
      pendingTasks: statusCounts.PENDING || 0,
      inProgressTasks: statusCounts.IN_PROGRESS || 0,
      underReviewTasks: statusCounts.UNDER_REVIEW || 0,
      onHoldTasks: statusCounts.ON_HOLD || 0,
      cancelledTasks: statusCounts.CANCELLED || 0,
      overdueTasks: employeeTasks.filter((task) => isOverdue(task, currentDate))
        .length,
      completionRate: getCompletionRate(employeeTasks),
      statusBreakdown: statusCounts,
    };
  });

  return {
    month,
    year,
    summary: {
      totalEmployees: rows.length,
      totalTasks: tasks.length,
      completedTasks: tasks.filter(
        (task) => getStatusCode(task) === "COMPLETED",
      ).length,
      pendingTasks: tasks.filter((task) => getStatusCode(task) === "PENDING")
        .length,
      overdueTasks: tasks.filter((task) => isOverdue(task, currentDate)).length,
      completionRate: getCompletionRate(tasks),
    },
    employees: rows,
  };
};

export const getTaskStatusPriorityReport = async (
  user,
  requestedMonth,
  requestedYear,
) => {
  const { month, year, startDate, endDate } = validatePeriod(
    requestedMonth,
    requestedYear,
  );

  const employees = await getScopedEmployees(user);
  const employeeIds = employees.map((employee) => employee._id);

  if (!employeeIds.length) {
    return {
      month,
      year,
      summary: {
        totalTasks: 0,
        completedTasks: 0,
        cancelledTasks: 0,
        overdueTasks: 0,
        completionRate: 0,
      },
      statusSummary: [],
      prioritySummary: [],
      employeeWorkload: [],
      tasks: [],
    };
  }

  const [tasks, statuses, priorities] = await Promise.all([
    getPopulatedTasks(getTaskQuery(employeeIds, startDate, endDate)),
    TaskStatus.find({ isActive: true })
      .select("name code")
      .sort({ name: 1 })
      .lean(),
    TaskPriority.find({ isActive: true })
      .select("name code")
      .sort({ name: 1 })
      .lean(),
  ]);

  const currentDate = now().toJSDate();

  const statusSummary = statuses.map((status) => {
    const matchingTasks = tasks.filter(
      (task) => getStatusCode(task) === status.code,
    );

    return {
      status: status.name,
      statusCode: status.code,
      totalTasks: matchingTasks.length,
      overdueTasks: matchingTasks.filter((task) => isOverdue(task, currentDate))
        .length,
    };
  });

  const prioritySummary = priorities.map((priority) => {
    const matchingTasks = tasks.filter(
      (task) => getPriorityCode(task) === priority.code,
    );

    return {
      priority: priority.name,
      priorityCode: priority.code,
      totalTasks: matchingTasks.length,
      completedTasks: matchingTasks.filter(
        (task) => getStatusCode(task) === "COMPLETED",
      ).length,
      overdueTasks: matchingTasks.filter((task) => isOverdue(task, currentDate))
        .length,
    };
  });

  const employeeTaskMap = new Map();

  employees.forEach((employee) => {
    employeeTaskMap.set(employee._id.toString(), {
      ...getEmployeeDetails(employee),
      totalTasks: 0,
      overdueTasks: 0,
    });
  });

  tasks.forEach((task) => {
    const employeeId = task.assignedTo?._id?.toString();
    const employee = employeeTaskMap.get(employeeId);

    if (!employee) return;

    employee.totalTasks += 1;

    if (isOverdue(task, currentDate)) {
      employee.overdueTasks += 1;
    }
  });

  return {
    month,
    year,
    summary: {
      totalTasks: tasks.length,
      completedTasks: tasks.filter(
        (task) => getStatusCode(task) === "COMPLETED",
      ).length,
      cancelledTasks: tasks.filter(
        (task) => getStatusCode(task) === "CANCELLED",
      ).length,
      overdueTasks: tasks.filter((task) => isOverdue(task, currentDate)).length,
      completionRate: getCompletionRate(tasks),
    },
    statusSummary,
    prioritySummary,
    employeeWorkload: Array.from(employeeTaskMap.values()),
    tasks: tasks.map(getTaskDetails),
  };
};

export const getTimesheetWorkHoursReport = async (
  user,
  requestedMonth,
  requestedYear,
) => {
  const { month, year } = validatePeriod(requestedMonth, requestedYear);

  const employees = await getScopedEmployees(user);
  const employeeIds = employees.map((employee) => employee._id);

  if (!employeeIds.length) {
    return {
      month,
      year,
      summary: {
        totalEmployees: 0,
        submitted: 0,
        draft: 0,
        notStarted: 0,
        totalMinutes: 0,
        totalHours: 0,
        totalEntries: 0,
      },
      employees: [],
      taskHours: [],
    };
  }

  const timesheets = await Timesheet.find({
    employee: { $in: employeeIds },
    month,
    year,
  }).lean();

  const timesheetMap = new Map(
    timesheets.map((timesheet) => [timesheet.employee.toString(), timesheet]),
  );

  const timesheetIds = timesheets.map((timesheet) => timesheet._id);

  const entries = timesheetIds.length
    ? await TimesheetEntry.find({
        timesheet: { $in: timesheetIds },
        employee: { $in: employeeIds },
      })
        .populate("task", "taskCode title")
        .lean()
    : [];

  const employeeEntryMap = new Map();
  const taskHoursMap = new Map();

  entries.forEach((entry) => {
    const employeeId = entry.employee.toString();

    employeeEntryMap.set(
      employeeId,
      (employeeEntryMap.get(employeeId) || 0) + 1,
    );

    const taskId = entry.task?._id?.toString();

    if (!taskId) return;

    if (!taskHoursMap.has(taskId)) {
      taskHoursMap.set(taskId, {
        taskId: entry.task._id,
        taskCode: entry.task.taskCode || "",
        taskTitle: entry.task.title || "",
        totalMinutes: 0,
        totalEntries: 0,
      });
    }

    const task = taskHoursMap.get(taskId);
    task.totalMinutes += entry.durationMinutes || 0;
    task.totalEntries += 1;
  });

  const rows = employees.map((employee) => {
    const timesheet = timesheetMap.get(employee._id.toString());

    const totalMinutes = timesheet?.totalMinutes || 0;
    const status = timesheet?.status || "NOT_STARTED";

    return {
      ...getEmployeeDetails(employee),
      timesheetId: timesheet?._id || null,
      status,
      totalMinutes,
      totalHours: Number((totalMinutes / 60).toFixed(2)),
      totalEntries: employeeEntryMap.get(employee._id.toString()) || 0,
      submittedAt: timesheet?.submittedAt || null,
      reopenedAt: timesheet?.reopenedAt || null,
    };
  });

  const totalMinutes = rows.reduce((total, row) => total + row.totalMinutes, 0);

  const taskHours = Array.from(taskHoursMap.values())
    .map((task) => ({
      ...task,
      totalHours: Number((task.totalMinutes / 60).toFixed(2)),
    }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes);

  return {
    month,
    year,
    summary: {
      totalEmployees: rows.length,
      submitted: rows.filter((row) => row.status === "SUBMITTED").length,
      draft: rows.filter((row) => row.status === "DRAFT").length,
      notStarted: rows.filter((row) => row.status === "NOT_STARTED").length,
      totalMinutes,
      totalHours: Number((totalMinutes / 60).toFixed(2)),
      totalEntries: entries.length,
    },
    employees: rows,
    taskHours,
  };
};
