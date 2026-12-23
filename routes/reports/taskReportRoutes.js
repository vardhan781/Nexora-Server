import express from "express";

import authMiddleware from "../../middlewares/authMiddleware.js";
import permissionMiddleware from "../../middlewares/permissionMiddleware.js";

import {
  getEmployeeTaskPerformance,
  getTaskStatusPriority,
  getTimesheetWorkHours,
} from "../../controllers/reports/taskReportController.js";

const taskReportRouter = express.Router();

taskReportRouter.get(
  "/performance",
  authMiddleware,
  permissionMiddleware("REPORTS_TASKS", "canView"),
  getEmployeeTaskPerformance,
);

taskReportRouter.get(
  "/status-priority",
  authMiddleware,
  permissionMiddleware("REPORTS_TASKS", "canView"),
  getTaskStatusPriority,
);

taskReportRouter.get(
  "/timesheet-hours",
  authMiddleware,
  permissionMiddleware("REPORTS_TASKS", "canView"),
  getTimesheetWorkHours,
);

export default taskReportRouter;
