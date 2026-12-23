import {
  getEmployeeTaskPerformanceReport,
  getTaskStatusPriorityReport,
  getTimesheetWorkHoursReport,
} from "../../services/reports/taskReportService.js";

const getReportPeriod = (req) => {
  const { month, year } = req.query;

  if (!month || !year) {
    throw new Error("Month and year are required.");
  }

  return { month, year };
};

const handleReportError = (res, error, reportName) => {
  console.error(`${reportName} report error:`, error);

  return res.status(400).json({
    success: false,
    message: error.message || `Failed to fetch ${reportName} report.`,
  });
};

export const getEmployeeTaskPerformance = async (req, res) => {
  try {
    const { month, year } = getReportPeriod(req);

    const data = await getEmployeeTaskPerformanceReport(req.user, month, year);

    return res.status(200).json({
      success: true,
      message: "Employee task performance report fetched successfully.",
      data,
    });
  } catch (error) {
    return handleReportError(res, error, "Employee task performance");
  }
};

export const getTaskStatusPriority = async (req, res) => {
  try {
    const { month, year } = getReportPeriod(req);

    const data = await getTaskStatusPriorityReport(req.user, month, year);

    return res.status(200).json({
      success: true,
      message: "Task status and priority report fetched successfully.",
      data,
    });
  } catch (error) {
    return handleReportError(res, error, "Task status and priority");
  }
};

export const getTimesheetWorkHours = async (req, res) => {
  try {
    const { month, year } = getReportPeriod(req);

    const data = await getTimesheetWorkHoursReport(req.user, month, year);

    return res.status(200).json({
      success: true,
      message: "Timesheet and work hours report fetched successfully.",
      data,
    });
  } catch (error) {
    return handleReportError(res, error, "Timesheet and work hours");
  }
};
