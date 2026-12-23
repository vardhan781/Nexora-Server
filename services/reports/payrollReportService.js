import Payroll from "../../models/payrollModel.js";
import { getReportEmployeeScope } from "../../utils/getReportEmployeeScope.js";

const validatePayrollPeriod = (month, year) => {
  const payrollMonth = Number(month);
  const payrollYear = Number(year);

  if (
    !Number.isInteger(payrollMonth) ||
    payrollMonth < 1 ||
    payrollMonth > 12
  ) {
    throw new Error("Invalid payroll month.");
  }

  if (
    !Number.isInteger(payrollYear) ||
    payrollYear < 2000 ||
    payrollYear > 2100
  ) {
    throw new Error("Invalid payroll year.");
  }

  return { payrollMonth, payrollYear };
};

const getEmployeeName = (employee) => {
  if (!employee) return "Unknown Employee";

  return [employee.firstName, employee.middleName, employee.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
};

const getPayrollQuery = async (user, month, year) => {
  const { payrollMonth, payrollYear } = validatePayrollPeriod(month, year);

  const employeeScope = await getReportEmployeeScope(user);

  const query = {
    isActive: true,
    payrollMonth,
    payrollYear,
  };

  if (employeeScope._id) {
    query.employee = employeeScope._id;
  }

  return {
    query,
    payrollMonth,
    payrollYear,
  };
};

const getPayrollRecords = async (query) => {
  return await Payroll.find(query)
    .populate({
      path: "employee",
      select:
        "employeeCode firstName middleName lastName department designation",
      populate: [
        {
          path: "department",
          select: "name",
        },
        {
          path: "designation",
          select: "name",
        },
      ],
    })
    .populate({
      path: "salaryStructure.salaryComponent",
      select: "name code componentType",
    })
    .sort({
      createdAt: -1,
    })
    .lean();
};

const calculatePayrollTotals = (payrolls) => {
  return payrolls.reduce(
    (totals, payroll) => {
      totals.totalEmployees += 1;
      totals.totalWorkingDays += payroll.workingDays || 0;
      totals.totalPayableDays += payroll.payableDays || 0;
      totals.totalPresentDays += payroll.presentDays || 0;
      totals.totalLeaveDays += payroll.leaveDays || 0;
      totals.totalAbsentDays += payroll.absentDays || 0;

      totals.totalGrossSalary += payroll.grossSalary || 0;
      totals.totalEarnings += payroll.totalEarnings || 0;
      totals.totalDeductions += payroll.totalDeductions || 0;
      totals.totalNetSalary += payroll.netSalary || 0;

      return totals;
    },
    {
      totalEmployees: 0,
      totalWorkingDays: 0,
      totalPayableDays: 0,
      totalPresentDays: 0,
      totalLeaveDays: 0,
      totalAbsentDays: 0,
      totalGrossSalary: 0,
      totalEarnings: 0,
      totalDeductions: 0,
      totalNetSalary: 0,
    },
  );
};

const roundAmount = (value) => Number(value.toFixed(2));

const formatEmployeePayroll = (payroll) => {
  const employee = payroll.employee;

  return {
    payrollId: payroll._id,

    employeeId: employee?._id || null,
    employeeCode: employee?.employeeCode || "",
    employeeName: getEmployeeName(employee),

    department: employee?.department?.name || "",
    designation: employee?.designation?.name || "",

    workingDays: payroll.workingDays,
    payableDays: payroll.payableDays,
    presentDays: payroll.presentDays,
    leaveDays: payroll.leaveDays,
    absentDays: payroll.absentDays,

    grossSalary: payroll.grossSalary,
    totalEarnings: payroll.totalEarnings,
    totalDeductions: payroll.totalDeductions,
    netSalary: payroll.netSalary,

    salaryStructure: (payroll.salaryStructure || []).map((item) => ({
      componentId: item.salaryComponent?._id || null,
      componentName: item.salaryComponent?.name || "Unknown Component",
      componentCode: item.salaryComponent?.code || "",
      componentType: item.salaryComponent?.componentType || "",
      value: item.value,
    })),

    generatedAt: payroll.generatedAt,
    remarks: payroll.remarks,
  };
};

export const getMonthlyPayrollSummaryReport = async (user, month, year) => {
  const { query, payrollMonth, payrollYear } = await getPayrollQuery(
    user,
    month,
    year,
  );

  const payrolls = await Payroll.find(query).lean();

  const summary = calculatePayrollTotals(payrolls);

  summary.averageNetSalary =
    summary.totalEmployees > 0
      ? roundAmount(summary.totalNetSalary / summary.totalEmployees)
      : 0;

  return {
    month: payrollMonth,
    year: payrollYear,
    summary,
  };
};

export const getEmployeePayrollRegisterReport = async (user, month, year) => {
  const { query, payrollMonth, payrollYear } = await getPayrollQuery(
    user,
    month,
    year,
  );

  const payrolls = await getPayrollRecords(query);

  const summary = calculatePayrollTotals(payrolls);

  const employees = payrolls
    .filter((payroll) => payroll.employee)
    .map(formatEmployeePayroll);

  return {
    month: payrollMonth,
    year: payrollYear,
    summary,
    employees,
  };
};

export const getSalaryDeductionAnalysisReport = async (user, month, year) => {
  const { query, payrollMonth, payrollYear } = await getPayrollQuery(
    user,
    month,
    year,
  );

  const payrolls = await getPayrollRecords(query);

  const componentMap = new Map();

  for (const payroll of payrolls) {
    for (const item of payroll.salaryStructure || []) {
      const component = item.salaryComponent;

      if (!component) continue;

      const componentId = component._id.toString();

      if (!componentMap.has(componentId)) {
        componentMap.set(componentId, {
          componentId: component._id,
          componentName: component.name,
          componentCode: component.code,
          componentType: component.componentType,
          totalAmount: 0,
          employeeIds: new Set(),
        });
      }

      const existing = componentMap.get(componentId);

      existing.totalAmount += item.value || 0;

      if (payroll.employee) {
        existing.employeeIds.add(payroll.employee.toString());
      }
    }
  }

  const componentSummary = Array.from(componentMap.values())
    .map((component) => ({
      componentId: component.componentId,
      componentName: component.componentName,
      componentCode: component.componentCode,
      componentType: component.componentType,
      totalAmount: roundAmount(component.totalAmount),
      employeeCount: component.employeeIds.size,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const totals = calculatePayrollTotals(payrolls);

  const summary = {
    totalEmployees: totals.totalEmployees,
    totalGrossSalary: totals.totalGrossSalary,
    totalEarnings: totals.totalEarnings,
    totalDeductions: totals.totalDeductions,
    totalNetSalary: totals.totalNetSalary,
  };

  const earnings = componentSummary.filter(
    (component) => component.componentType === "Earning",
  );

  const deductions = componentSummary.filter(
    (component) => component.componentType === "Deduction",
  );

  return {
    month: payrollMonth,
    year: payrollYear,
    summary,
    componentSummary,
    earnings,
    deductions,
  };
};
