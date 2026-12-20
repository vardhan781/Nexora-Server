import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import permissionMiddleware from "../middlewares/permissionMiddleware.js";

import {
  getMyTimesheet,
  getMyTimesheetTasks,
  addTimesheetEntry,
  updateTimesheetEntry,
  deleteTimesheetEntry,
  submitMyTimesheet,
  getTeamTimesheets,
  getTeamMemberTimesheet,
} from "../controllers/timesheetController.js";

const timesheetRouter = express.Router();

timesheetRouter.get("/my-timesheet", authMiddleware, getMyTimesheet);

timesheetRouter.get("/my-tasks", authMiddleware, getMyTimesheetTasks);

timesheetRouter.post(
  "/add",
  authMiddleware,
  permissionMiddleware("MY_TIMESHEET", "canCreate"),
  addTimesheetEntry,
);

timesheetRouter.put(
  "/:entryId",
  authMiddleware,
  permissionMiddleware("MY_TIMESHEET", "canEdit"),
  updateTimesheetEntry,
);

timesheetRouter.delete(
  "/:entryId",
  authMiddleware,
  permissionMiddleware("MY_TIMESHEET", "canDelete"),
  deleteTimesheetEntry,
);

timesheetRouter.post(
  "/submit",
  authMiddleware,
  permissionMiddleware("MY_TIMESHEET", "canEdit"),
  submitMyTimesheet,
);
timesheetRouter.get(
  "/team",
  authMiddleware,
  permissionMiddleware("TEAM_TIMESHEETS", "canView"),
  getTeamTimesheets,
);

timesheetRouter.get(
  "/team/:employeeId",
  authMiddleware,
  permissionMiddleware("TEAM_TIMESHEETS", "canView"),
  getTeamMemberTimesheet,
);

export default timesheetRouter;
