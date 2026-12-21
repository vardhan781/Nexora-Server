import {
  getDailyAttendanceReportService,
  getMonthlyAttendanceSummaryService,
  getLateEarlyAttendanceReportService,
} from "../../services/reports/attendanceReportService.js";

export const getDailyAttendanceReport = async (req, res) => {
  try {
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({
        success: false,
        message: "Date is required.",
      });
    }

    const data = await getDailyAttendanceReportService(req.user, date);

    return res.status(200).json({
      success: true,
      message: "Daily attendance report fetched successfully.",
      data,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to fetch daily attendance report.",
    });
  }
};

export const getMonthlyAttendanceSummary = async (req, res) => {
  try {
    const { month, year } = req.query;

    if (!month || !year) {
      return res.status(400).json({
        success: false,
        message: "Month and year are required.",
      });
    }

    const data = await getMonthlyAttendanceSummaryService(
      req.user,
      month,
      year,
    );

    return res.status(200).json({
      success: true,
      message: "Monthly attendance summary fetched successfully.",
      data,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to fetch monthly attendance summary.",
    });
  }
};

export const getLateEarlyAttendanceReport = async (req, res) => {
  try {
    const { month, year } = req.query;

    if (!month || !year) {
      return res.status(400).json({
        success: false,
        message: "Month and year are required.",
      });
    }

    const data = await getLateEarlyAttendanceReportService(
      req.user,
      month,
      year,
    );

    return res.status(200).json({
      success: true,
      message: "Late arrival and early checkout report fetched successfully.",
      data,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message:
        error.message ||
        "Failed to fetch late arrival and early checkout report.",
    });
  }
};
