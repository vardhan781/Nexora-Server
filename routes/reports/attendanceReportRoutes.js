import express from "express";
import authMiddleware from "../../middlewares/authMiddleware.js";
import permissionMiddleware from "../../middlewares/permissionMiddleware.js";

import {
  getDailyAttendanceReport,
  getMonthlyAttendanceSummary,
  getLateEarlyAttendanceReport,
} from "../../controllers/reports/attendanceReportController.js";

const attendanceReportRouter = express.Router();

attendanceReportRouter.get(
  "/daily",
  authMiddleware,
  permissionMiddleware("REPORTS_ATTENDANCE", "canView"),
  getDailyAttendanceReport,
);

attendanceReportRouter.get(
  "/monthly",
  authMiddleware,
  permissionMiddleware("REPORTS_ATTENDANCE", "canView"),
  getMonthlyAttendanceSummary,
);

attendanceReportRouter.get(
  "/late-early",
  authMiddleware,
  permissionMiddleware("REPORTS_ATTENDANCE", "canView"),
  getLateEarlyAttendanceReport,
);

export default attendanceReportRouter;
