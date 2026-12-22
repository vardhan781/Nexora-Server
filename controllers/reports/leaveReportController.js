import {
  getLeaveSummaryReport,
  getLeaveRequestHistoryReport,
} from "../../services/reports/leaveReportService.js";

export const getLeaveSummary = async (req, res) => {
  try {
    const { year } = req.query;

    if (!year) {
      return res.status(400).json({
        success: false,
        message: "Year is required.",
      });
    }

    const data = await getLeaveSummaryReport(req.user, year);

    return res.status(200).json({
      success: true,
      message: "Leave summary report fetched successfully.",
      data,
    });
  } catch (error) {
    console.error("Leave summary report error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to fetch leave summary report.",
    });
  }
};

export const getLeaveRequestHistory = async (req, res) => {
  try {
    const { year } = req.query;

    if (!year) {
      return res.status(400).json({
        success: false,
        message: "Year is required.",
      });
    }

    const data = await getLeaveRequestHistoryReport(req.user, year);

    return res.status(200).json({
      success: true,
      message: "Leave request history fetched successfully.",
      data,
    });
  } catch (error) {
    console.error("Leave request history report error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to fetch leave request history.",
    });
  }
};
