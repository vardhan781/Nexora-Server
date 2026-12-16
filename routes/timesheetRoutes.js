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

export default timesheetRouter;
