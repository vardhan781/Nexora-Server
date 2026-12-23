import express from "express";

import authMiddleware from "../../middlewares/authMiddleware.js";
import permissionMiddleware from "../../middlewares/permissionMiddleware.js";

import {
  getLeadPipeline,
  getLeadConversion,
  getClientAssignment,
} from "../../controllers/reports/crmReportController.js";

const crmReportRouter = express.Router();

crmReportRouter.get(
  "/lead-pipeline",
  authMiddleware,
  permissionMiddleware("REPORTS_CRM", "canView"),
  getLeadPipeline,
);

crmReportRouter.get(
  "/lead-conversion",
  authMiddleware,
  permissionMiddleware("REPORTS_CRM", "canView"),
  getLeadConversion,
);

crmReportRouter.get(
  "/client-assignment",
  authMiddleware,
  permissionMiddleware("REPORTS_CRM", "canView"),
  getClientAssignment,
);

export default crmReportRouter;
