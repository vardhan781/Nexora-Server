import LeaveRequest from "../../models/leaveRequestModel.js";
import LeaveBalance from "../../models/leaveBalanceModel.js";
import LeaveType from "../../models/leaveTypeModel.js";
import Employee from "../../models/employeeModel.js";

import { getReportEmployeeScope } from "../../utils/getReportEmployeeScope.js";
import { DateTime } from "luxon";
import { APP_TIMEZONE } from "../../utils/dateUtils.js";

const getScopedEmployees = async (user) => {
  const scope = await getReportEmployeeScope(user);

  return Employee.find(scope)
    .populate("department", "name code")
    .populate("designation", "name code")
    .populate("employeeStatus", "name code")
    .sort({
      firstName: 1,
      lastName: 1,
    })
    .lean();
};

const getEmployeeName = (employee) => {
  if (!employee) return "Unknown Employee";

  return [employee.firstName, employee.middleName, employee.lastName]
    .filter(Boolean)
    .join(" ");
};

const validateYear = (year) => {
  const parsedYear = Number(year);

  if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
    throw new Error("Please provide a valid year.");
  }

  return parsedYear;
};

const getYearRange = (year) => {
  const start = DateTime.fromObject(
    { year, month: 1, day: 1 },
    { zone: APP_TIMEZONE },
  );

  return {
    startDate: start.startOf("day").toJSDate(),
    endDate: start.endOf("year").toJSDate(),
  };
};

const getEmployeeDetails = (employee) => ({
  employeeId: employee?._id || null,
  employeeCode: employee?.employeeCode || "",
  employeeName: getEmployeeName(employee),
  department: employee?.department?.name || "",
  designation: employee?.designation?.name || "",
  employeeStatus: employee?.employeeStatus?.name || "",
});

const getRemainingDays = (allocatedDays, usedDays) =>
  Math.max(0, Number((allocatedDays - usedDays).toFixed(2)));

export const getLeaveSummaryReport = async (user, year) => {
  const selectedYear = validateYear(year);

  const employees = await getScopedEmployees(user);
  const employeeIds = employees.map((employee) => employee._id);

  const [leaveBalances, leaveTypes, leaveRequests] = await Promise.all([
    LeaveBalance.find({
      employee: { $in: employeeIds },
      year: selectedYear,
      isActive: true,
    })
      .populate("leaveType", "name code")
      .lean(),

    LeaveType.find({ isActive: true })
      .select("name code")
      .sort({ name: 1 })
      .lean(),

    LeaveRequest.find({
      employee: { $in: employeeIds },
      isActive: true,
      fromDate: { $lte: getYearRange(selectedYear).endDate },
      toDate: { $gte: getYearRange(selectedYear).startDate },
    })
      .populate("requestStatus", "name code")
      .lean(),
  ]);

  const balanceMap = new Map();

  leaveBalances.forEach((balance) => {
    const employeeId = balance.employee.toString();

    if (!balanceMap.has(employeeId)) {
      balanceMap.set(employeeId, []);
    }

    balanceMap.get(employeeId).push(balance);
  });

  const requestMap = new Map();

  leaveRequests.forEach((request) => {
    const employeeId = request.employee.toString();

    if (!requestMap.has(employeeId)) {
      requestMap.set(employeeId, []);
    }

    requestMap.get(employeeId).push(request);
  });

  const rows = employees.map((employee) => {
    const employeeBalances = balanceMap.get(employee._id.toString()) || [];

    const employeeRequests = requestMap.get(employee._id.toString()) || [];

    const leaveTypeBalances = employeeBalances.map((balance) => {
      const allocatedDays = balance.allocatedDays || 0;
      const usedDays = balance.usedDays || 0;

      return {
        leaveTypeId: balance.leaveType?._id || null,
        leaveType: balance.leaveType?.name || "Unknown",
        leaveTypeCode: balance.leaveType?.code || "",
        allocatedDays,
        usedDays,
        remainingDays: getRemainingDays(allocatedDays, usedDays),
      };
    });

    const totalAllocatedDays = leaveTypeBalances.reduce(
      (total, item) => total + item.allocatedDays,
      0,
    );

    const totalUsedDays = leaveTypeBalances.reduce(
      (total, item) => total + item.usedDays,
      0,
    );

    const totalRemainingDays = leaveTypeBalances.reduce(
      (total, item) => total + item.remainingDays,
      0,
    );

    return {
      ...getEmployeeDetails(employee),

      totalAllocatedDays,
      totalUsedDays,
      totalRemainingDays,

      pendingRequests: employeeRequests.filter(
        (request) => request.requestStatus?.code === "PENDING",
      ).length,

      approvedRequests: employeeRequests.filter(
        (request) => request.requestStatus?.code === "APPROVED",
      ).length,

      rejectedRequests: employeeRequests.filter(
        (request) => request.requestStatus?.code === "REJECTED",
      ).length,

      leaveTypeBalances,
    };
  });

  const leaveTypeSummary = leaveTypes.map((leaveType) => {
    const matchingBalances = leaveBalances.filter(
      (balance) =>
        balance.leaveType?._id?.toString() === leaveType._id.toString(),
    );

    const allocatedDays = matchingBalances.reduce(
      (total, balance) => total + (balance.allocatedDays || 0),
      0,
    );

    const usedDays = matchingBalances.reduce(
      (total, balance) => total + (balance.usedDays || 0),
      0,
    );

    return {
      leaveTypeId: leaveType._id,
      leaveType: leaveType.name,
      leaveTypeCode: leaveType.code,
      allocatedDays,
      usedDays,
      remainingDays: getRemainingDays(allocatedDays, usedDays),
      employeesWithBalance: matchingBalances.length,
    };
  });

  return {
    year: selectedYear,

    summary: {
      totalEmployees: employees.length,

      totalAllocatedDays: rows.reduce(
        (total, row) => total + row.totalAllocatedDays,
        0,
      ),

      totalUsedDays: rows.reduce((total, row) => total + row.totalUsedDays, 0),

      totalRemainingDays: rows.reduce(
        (total, row) => total + row.totalRemainingDays,
        0,
      ),

      totalPendingRequests: rows.reduce(
        (total, row) => total + row.pendingRequests,
        0,
      ),
    },

    leaveTypeSummary,
    employees: rows,
  };
};

export const getLeaveRequestHistoryReport = async (user, year) => {
  const selectedYear = validateYear(year);
  const { startDate, endDate } = getYearRange(selectedYear);

  const employees = await getScopedEmployees(user);
  const employeeIds = employees.map((employee) => employee._id);

  const requests = await LeaveRequest.find({
    employee: { $in: employeeIds },
    isActive: true,
    fromDate: { $lte: endDate },
    toDate: { $gte: startDate },
  })
    .populate("leaveType", "name code")
    .populate("requestStatus", "name code")
    .populate("approvedBy", "employeeCode firstName middleName lastName")
    .sort({ fromDate: -1, createdAt: -1 })
    .lean();

  const employeeMap = new Map(
    employees.map((employee) => [employee._id.toString(), employee]),
  );

  const rows = requests.map((request) => {
    const employee = employeeMap.get(request.employee.toString());

    const approvedBy = request.approvedBy
      ? getEmployeeName(request.approvedBy)
      : "";

    return {
      requestId: request._id,

      ...getEmployeeDetails(employee),

      leaveType: request.leaveType?.name || "Unknown",
      leaveTypeCode: request.leaveType?.code || "",

      fromDate: request.fromDate,
      toDate: request.toDate,
      totalDays: request.totalDays,

      reason: request.reason || "",

      status: request.requestStatus?.name || "Unknown",
      statusCode: request.requestStatus?.code || "UNKNOWN",

      approvedBy,
      approvedAt: request.approvedAt,
      approvalRemarks: request.approvalRemarks || "",

      attachment: request.attachment || "",
      requestedAt: request.createdAt,
    };
  });

  const statusSummary = {
    totalRequests: rows.length,

    pending: rows.filter((row) => row.statusCode === "PENDING").length,

    approved: rows.filter((row) => row.statusCode === "APPROVED").length,

    rejected: rows.filter((row) => row.statusCode === "REJECTED").length,
  };

  return {
    year: selectedYear,
    summary: statusSummary,
    requests: rows,
  };
};
