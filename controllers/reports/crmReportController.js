import {
  getLeadPipelineReport,
  getLeadConversionReport,
  getClientAssignmentReport,
} from "../../services/reports/crmReportService.js";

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

export const getLeadPipeline = async (req, res) => {
  try {
    const { month, year } = getReportPeriod(req);

    const data = await getLeadPipelineReport(req.user, month, year);

    return res.status(200).json({
      success: true,
      message: "Lead pipeline report fetched successfully.",
      data,
    });
  } catch (error) {
    return handleReportError(res, error, "Lead pipeline");
  }
};

export const getLeadConversion = async (req, res) => {
  try {
    const { month, year } = getReportPeriod(req);

    const data = await getLeadConversionReport(req.user, month, year);

    return res.status(200).json({
      success: true,
      message: "Lead conversion report fetched successfully.",
      data,
    });
  } catch (error) {
    return handleReportError(res, error, "Lead conversion");
  }
};

export const getClientAssignment = async (req, res) => {
  try {
    const data = await getClientAssignmentReport(req.user);

    return res.status(200).json({
      success: true,
      message: "Client assignment report fetched successfully.",
      data,
    });
  } catch (error) {
    return handleReportError(res, error, "Client assignment");
  }
};
