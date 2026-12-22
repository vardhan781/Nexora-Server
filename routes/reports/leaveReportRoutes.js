import express from "express";

import {
  getLeaveSummary,
  getLeaveRequestHistory,
} from "../../controllers/reports/leaveReportController.js";

import permissionMiddleware from "../../middlewares/permissionMiddleware.js";
import authMiddleware from "../../middlewares/authMiddleware.js";

const leaveReportRouter = express.Router();

leaveReportRouter.get(
  "/summary",
  authMiddleware,
  permissionMiddleware("REPORTS_LEAVE", "canView"),
  getLeaveSummary,
);

leaveReportRouter.get(
  "/history",
  authMiddleware,
  permissionMiddleware("REPORTS_LEAVE", "canView"),
  getLeaveRequestHistory,
);

export default leaveReportRouter;
