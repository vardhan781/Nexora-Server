import express from "express";
import authMiddleware from "../../middlewares/authMiddleware.js";
import permissionMiddleware from "../../middlewares/permissionMiddleware.js";

import {
  getEmployeeDirectoryReportController,
  getDepartmentWiseReportController,
  getEmployeeJoiningExitReportController,
  getEmployeeStatusReportController,
} from "../../controllers/reports/hrReportController.js";

const hrReportRouter = express.Router();

hrReportRouter.get(
  "/employee-directory",
  authMiddleware,
  permissionMiddleware("REPORTS_HR", "canView"),
  getEmployeeDirectoryReportController,
);

hrReportRouter.get(
  "/department-wise",
  authMiddleware,
  permissionMiddleware("REPORTS_HR", "canView"),
  getDepartmentWiseReportController,
);

hrReportRouter.get(
  "/joining-exit",
  authMiddleware,
  permissionMiddleware("REPORTS_HR", "canView"),
  getEmployeeJoiningExitReportController,
);

hrReportRouter.get(
  "/employee-status",
  authMiddleware,
  permissionMiddleware("REPORTS_HR", "canView"),
  getEmployeeStatusReportController,
);

export default hrReportRouter;
