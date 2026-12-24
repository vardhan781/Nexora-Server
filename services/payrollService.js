import Payroll from "../models/payrollModel.js";
import Employee from "../models/employeeModel.js";
import EmployeeSalary from "../models/employeeSalaryModel.js";
import Attendance from "../models/attendanceModel.js";
import AttendanceStatus from "../models/attendanceStatusModel.js";
import SalaryComponent from "../models/salaryComponentModel.js";
import Timesheet from "../models/timesheetModel.js";
import Holiday from "../models/holidayModel.js";
import {
  getMonthEnd,
  getMonthStart,
  getWeekdayCode,
} from "../utils/dateUtils.js";

const getMonthDateRange = (month, year) => ({
  startDate: getMonthStart(month, year),
  endDate: getMonthEnd(month, year),
});

const calculateAttendanceSummary = async (
  employee,
  payrollMonth,
  payrollYear,
) => {
  const { startDate, endDate } = getMonthDateRange(payrollMonth, payrollYear);

  const attendanceStatuses = await AttendanceStatus.find({
    isActive: true,
  });

  const statusMap = attendanceStatuses.reduce((acc, status) => {
    acc[status.code] = status._id.toString();
    return acc;
  }, {});

  const attendances = await Attendance.find({
    employee: employee._id,
    attendanceDate: {
      $gte: startDate,
      $lte: endDate,
    },
    isActive: true,
  });

  let presentDays = 0;
  let leaveDays = 0;

  attendances.forEach((attendance) => {
    const statusId = attendance.attendanceStatus.toString();

    if (statusId === statusMap.PRESENT) {
      presentDays += 1;
    } else if (statusId === statusMap.LEAVE) {
      leaveDays += 1;
    } else if (statusId === statusMap.HALF_DAY) {
      presentDays += 0.5;
    }
  });

  const holidays = await Holiday.countDocuments({
    date: {
      $gte: startDate,
      $lte: endDate,
    },
    isActive: true,
  });

  let weeklyOffs = 0;

  if (employee.shift?.weeklyOffDays?.length) {
    const weeklyOffDays = employee.shift.weeklyOffDays;

    for (
      let currentDate = new Date(startDate);
      currentDate <= endDate;
      currentDate.setDate(currentDate.getDate() + 1)
    ) {
      const dayName = getWeekdayCode(currentDate);

      if (weeklyOffDays.includes(dayName)) {
        weeklyOffs++;
      }
    }
  }

  const totalDays = endDate.getDate();

  const workingDays = Math.max(totalDays - weeklyOffs - holidays, 0);

  const absentDays = Math.max(workingDays - presentDays - leaveDays, 0);

  const payableDays = presentDays + leaveDays;

  return {
    workingDays,
    payableDays,
    presentDays,
    leaveDays,
    absentDays,
  };
};

const calculateSalaryStructure = (employeeSalary, payableDays, workingDays) => {
  const proratedGrossSalary =
    workingDays > 0
      ? (employeeSalary.grossSalary / workingDays) * payableDays
      : 0;

  let totalEarnings = 0;
  let totalDeductions = 0;

  const salaryStructure = [];

  for (const structure of employeeSalary.salaryStructure) {
    const component = structure.salaryComponent;

    if (!component || !component.isActive) {
      continue;
    }

    let calculatedValue = 0;

    if (component.calculationType === "Fixed") {
      calculatedValue =
        workingDays > 0 ? (structure.value / workingDays) * payableDays : 0;
    } else if (component.calculationType === "Percentage") {
      calculatedValue = (proratedGrossSalary * structure.value) / 100;
    }

    calculatedValue = Number(calculatedValue.toFixed(2));

    salaryStructure.push({
      salaryComponent: component._id,
      value: calculatedValue,
    });

    if (component.componentType === "Earning") {
      totalEarnings += calculatedValue;
    } else if (component.componentType === "Deduction") {
      totalDeductions += calculatedValue;
    }
  }

  totalEarnings = Number(totalEarnings.toFixed(2));
  totalDeductions = Number(totalDeductions.toFixed(2));

  return {
    grossSalary: Number(proratedGrossSalary.toFixed(2)),
    totalEarnings,
    totalDeductions,
    netSalary: Number((totalEarnings - totalDeductions).toFixed(2)),
    salaryStructure,
  };
};

const calculatePayrollSummary = async (
  employeeId,
  payrollMonth,
  payrollYear,
) => {
  const employee = await Employee.findOne({
    _id: employeeId,
    isActive: true,
  }).populate("shift");

  if (!employee) {
    throw new Error("Employee not found.");
  }

  const { endDate } = getMonthDateRange(payrollMonth, payrollYear);

  const timesheet = await Timesheet.findOne({
    employee: employee._id,
    month: payrollMonth,
    year: payrollYear,
  });

  if (!timesheet || timesheet.status !== "SUBMITTED") {
    throw new Error(
      "Payroll cannot be processed. Employee's monthly timesheet has not been submitted.",
    );
  }

  const employeeSalary = await EmployeeSalary.findOne({
    employee: employee._id,
    effectiveFrom: {
      $lte: endDate,
    },
    isActive: true,
  })
    .sort({
      effectiveFrom: -1,
    })
    .populate("salaryStructure.salaryComponent");

  if (!employeeSalary) {
    throw new Error("Salary structure not found for this employee.");
  }

  const attendanceSummary = await calculateAttendanceSummary(
    employee,
    payrollMonth,
    payrollYear,
  );

  const salarySummary = calculateSalaryStructure(
    employeeSalary,
    attendanceSummary.payableDays,
    attendanceSummary.workingDays,
  );

  return {
    employee,

    payrollMonth,
    payrollYear,

    ...attendanceSummary,
    ...salarySummary,
  };
};

export const generatePayrollService = async (
  employeeId,
  payrollMonth,
  payrollYear,
  userId,
) => {
  const existingPayroll = await Payroll.findOne({
    employee: employeeId,
    payrollMonth,
    payrollYear,
    isActive: true,
  });

  if (existingPayroll) {
    throw new Error("Payroll has already been generated for this month.");
  }

  const payrollSummary = await calculatePayrollSummary(
    employeeId,
    payrollMonth,
    payrollYear,
  );

  const payroll = await Payroll.create({
    employee: payrollSummary.employee._id,

    payrollMonth,
    payrollYear,

    workingDays: payrollSummary.workingDays,
    payableDays: payrollSummary.payableDays,
    presentDays: payrollSummary.presentDays,
    leaveDays: payrollSummary.leaveDays,
    absentDays: payrollSummary.absentDays,

    grossSalary: payrollSummary.grossSalary,
    totalEarnings: payrollSummary.totalEarnings,
    totalDeductions: payrollSummary.totalDeductions,
    netSalary: payrollSummary.netSalary,

    salaryStructure: payrollSummary.salaryStructure,

    createdBy: userId,
    updatedBy: userId,
  });

  return await Payroll.findById(payroll._id)
    .populate("employee")
    .populate("salaryStructure.salaryComponent");
};

export const previewPayrollService = async (
  employeeId,
  payrollMonth,
  payrollYear,
) => {
  const existingPayroll = await Payroll.findOne({
    employee: employeeId,
    payrollMonth,
    payrollYear,
    isActive: true,
  });

  if (existingPayroll) {
    throw new Error("Payroll has already been generated for this month.");
  }

  return await calculatePayrollSummary(employeeId, payrollMonth, payrollYear);
};

export const getPayrollService = async (filters) => {
  const query = {
    isActive: true,
  };

  if (filters.payrollMonth) {
    query.payrollMonth = Number(filters.payrollMonth);
  }

  if (filters.payrollYear) {
    query.payrollYear = Number(filters.payrollYear);
  }

  if (filters.employee) {
    query.employee = filters.employee;
  }

  let payrolls = await Payroll.find(query)
    .populate({
      path: "employee",
      populate: [
        {
          path: "department",
        },
        {
          path: "designation",
        },
      ],
    })
    .populate("salaryStructure.salaryComponent")
    .sort({
      payrollYear: -1,
      payrollMonth: -1,
      createdAt: -1,
    });

  if (filters.department) {
    payrolls = payrolls.filter(
      (payroll) =>
        payroll.employee?.department?._id.toString() === filters.department,
    );
  }

  return payrolls;
};

export const getPayrollByIdService = async (id) => {
  const payroll = await Payroll.findOne({
    _id: id,
    isActive: true,
  })
    .populate({
      path: "employee",
      populate: [
        {
          path: "department",
        },
        {
          path: "designation",
        },
        {
          path: "employeeType",
        },
        {
          path: "employeeStatus",
        },
        {
          path: "reportingManager",
          select: "firstName middleName lastName employeeCode",
        },
        {
          path: "shift",
        },
      ],
    })
    .populate("salaryStructure.salaryComponent")
    .populate("createdBy", "name email")
    .populate("updatedBy", "name email");

  if (!payroll) {
    throw new Error("Payroll not found.");
  }

  return payroll;
};

export const generateAllPayrollService = async (
  payrollMonth,
  payrollYear,
  userId,
) => {
  const employees = await Employee.find({
    isActive: true,
  }).select("_id firstName middleName lastName employeeCode");

  const generatedPayrolls = [];
  const failedPayrolls = [];

  for (const employee of employees) {
    try {
      const payroll = await generatePayrollService(
        employee._id,
        payrollMonth,
        payrollYear,
        userId,
      );

      generatedPayrolls.push({
        employeeId: employee._id,
        employeeCode: employee.employeeCode,
        employeeName:
          `${employee.firstName} ${employee.middleName} ${employee.lastName}`
            .replace(/\s+/g, " ")
            .trim(),
        payrollId: payroll._id,
      });
    } catch (error) {
      failedPayrolls.push({
        employeeId: employee._id,
        employeeCode: employee.employeeCode,
        employeeName:
          `${employee.firstName} ${employee.middleName} ${employee.lastName}`
            .replace(/\s+/g, " ")
            .trim(),
        reason: error.message,
      });
    }
  }

  return {
    totalEmployees: employees.length,
    generatedCount: generatedPayrolls.length,
    failedCount: failedPayrolls.length,
    generatedPayrolls,
    failedPayrolls,
  };
};

export const getMyPayslipsService = async (userId) => {
  const employee = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!employee) {
    throw new Error("Employee profile not found.");
  }

  return await Payroll.find({
    employee: employee._id,
    isActive: true,
  })
    .populate({
      path: "employee",
      populate: [{ path: "department" }, { path: "designation" }],
    })
    .populate("salaryStructure.salaryComponent")
    .sort({
      payrollYear: -1,
      payrollMonth: -1,
    });
};

export const getMyPayslipByIdService = async (userId, payrollId) => {
  const employee = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!employee) {
    throw new Error("Employee profile not found.");
  }

  const payroll = await Payroll.findOne({
    _id: payrollId,
    employee: employee._id,
    isActive: true,
  })
    .populate({
      path: "employee",
      populate: [
        { path: "department" },
        { path: "designation" },
        { path: "employeeType" },
        { path: "employeeStatus" },
        { path: "reportingManager" },
        { path: "shift" },
      ],
    })
    .populate("salaryStructure.salaryComponent");

  if (!payroll) {
    throw new Error("Payslip not found.");
  }

  return payroll;
};
