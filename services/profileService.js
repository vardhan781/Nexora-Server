import User from "../models/userModel.js";
import Employee from "../models/employeeModel.js";
import Payroll from "../models/payrollModel.js";
import LeaveBalance from "../models/leaveBalanceModel.js";

const getCurrentYear = () => {
  return Number(
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
    }).format(new Date()),
  );
};

export const getMyProfile = async (userId) => {
  const user = await User.findById(userId)
    .select(
      "firstName lastName username email role employee isActive createdAt",
    )
    .populate("role", "roleName roleCode description")
    .lean();

  if (!user || !user.isActive) {
    throw new Error("User not found");
  }

  let employee = null;

  if (user.employee) {
    employee = await Employee.findOne({
      _id: user.employee,
      isActive: true,
    })
      .select("-createdBy -updatedBy -__v")
      .populate("department", "name code")
      .populate("designation", "name code")
      .populate("employeeType", "name code")
      .populate("employeeStatus", "name code")
      .populate(
        "reportingManager",
        "employeeCode firstName middleName lastName profileImage",
      )
      .populate("shift", "name code startTime endTime totalHours")
      .lean();

    if (employee?.user && employee.user.toString() !== userId.toString()) {
      throw new Error("Employee profile relationship is invalid");
    }
  }

  if (!employee) {
    employee = await Employee.findOne({
      user: userId,
      isActive: true,
    })
      .select("-createdBy -updatedBy -__v")
      .populate("department", "name code")
      .populate("designation", "name code")
      .populate("employeeType", "name code")
      .populate("employeeStatus", "name code")
      .populate(
        "reportingManager",
        "employeeCode firstName middleName lastName profileImage",
      )
      .populate("shift", "name code startTime endTime totalHours")
      .lean();
  }

  if (!employee) {
    throw new Error("Employee profile not found");
  }

  const currentYear = getCurrentYear();

  const latestPayroll = await Payroll.findOne({
    employee: employee._id,
    isActive: true,
  })
    .select(
      "payrollMonth payrollYear workingDays payableDays presentDays leaveDays absentDays grossSalary totalEarnings totalDeductions netSalary salaryStructure generatedAt remarks",
    )
    .populate("salaryStructure.salaryComponent", "name code componentType")
    .sort({
      payrollYear: -1,
      payrollMonth: -1,
      generatedAt: -1,
    })
    .lean();

  const leaveBalances = await LeaveBalance.find({
    employee: employee._id,
    year: currentYear,
    isActive: true,
  })
    .populate("leaveType")
    .sort({
      createdAt: 1,
    })
    .lean();

  const formattedLeaveBalances = leaveBalances.map((balance) => ({
    ...balance,
    remainingDays: balance.allocatedDays - balance.usedDays,
  }));

  return {
    account: {
      _id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },

    employee,

    payroll: latestPayroll,

    leaveBalances: formattedLeaveBalances,

    currentYear,
  };
};
