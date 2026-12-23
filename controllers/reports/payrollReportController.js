import {
  getMonthlyPayrollSummaryReport,
  getEmployeePayrollRegisterReport,
  getSalaryDeductionAnalysisReport,
} from "../../services/reports/payrollReportService.js";

const getReportPeriod = (req) => {
  const { month, year } = req.query;

  if (!month || !year) {
    throw new Error("Payroll month and year are required.");
  }

  return { month, year };
};

export const getMonthlyPayrollSummary = async (req, res) => {
  try {
    const { month, year } = getReportPeriod(req);

    const report = await getMonthlyPayrollSummaryReport(req.user, month, year);

    return res.status(200).json({
      success: true,
      message: "Monthly payroll summary fetched successfully.",
      data: report,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to fetch monthly payroll summary.",
    });
  }
};

export const getEmployeePayrollRegister = async (req, res) => {
  try {
    const { month, year } = getReportPeriod(req);

    const report = await getEmployeePayrollRegisterReport(
      req.user,
      month,
      year,
    );

    return res.status(200).json({
      success: true,
      message: "Employee payroll register fetched successfully.",
      data: report,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to fetch employee payroll register.",
    });
  }
};

export const getSalaryDeductionAnalysis = async (req, res) => {
  try {
    const { month, year } = getReportPeriod(req);

    const report = await getSalaryDeductionAnalysisReport(
      req.user,
      month,
      year,
    );

    return res.status(200).json({
      success: true,
      message: "Salary and deduction analysis fetched successfully.",
      data: report,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message:
        error.message || "Failed to fetch salary and deduction analysis.",
    });
  }
};
