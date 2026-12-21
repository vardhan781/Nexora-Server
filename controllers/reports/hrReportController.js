import {
  getEmployeeDirectoryReport,
  getDepartmentWiseReport,
  getEmployeeJoiningExitReport,
  getEmployeeStatusReport,
} from "../../services/reports/hrReportService.js";

export const getEmployeeDirectoryReportController = async (req, res) => {
  try {
    const report = await getEmployeeDirectoryReport(req.user);

    return res.status(200).json({
      success: true,
      message: "Employee directory report fetched successfully",
      data: report,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getDepartmentWiseReportController = async (req, res) => {
  try {
    const report = await getDepartmentWiseReport(req.user);

    return res.status(200).json({
      success: true,
      message: "Department-wise employee report fetched successfully",
      data: report,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getEmployeeJoiningExitReportController = async (req, res) => {
  try {
    const report = await getEmployeeJoiningExitReport(req.user);

    return res.status(200).json({
      success: true,
      message: "Employee joining and exit report fetched successfully",
      data: report,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getEmployeeStatusReportController = async (req, res) => {
  try {
    const report = await getEmployeeStatusReport(req.user);

    return res.status(200).json({
      success: true,
      message: "Employee status report fetched successfully",
      data: report,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
