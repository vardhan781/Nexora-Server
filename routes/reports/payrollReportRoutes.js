import express from "express";

import {
  getMonthlyPayrollSummary,
  getEmployeePayrollRegister,
  getSalaryDeductionAnalysis,
} from "../../controllers/reports/payrollReportController.js";

import permissionMiddleware from "../../middlewares/permissionMiddleware.js";
import authMiddleware from "../../middlewares/authMiddleware.js";

const payrollReportRouter = express.Router();

payrollReportRouter.get(
  "/summary",
  authMiddleware,
  permissionMiddleware("REPORTS_PAYROLL", "canView"),
  getMonthlyPayrollSummary,
);

payrollReportRouter.get(
  "/register",
  authMiddleware,
  permissionMiddleware("REPORTS_PAYROLL", "canView"),
  getEmployeePayrollRegister,
);

payrollReportRouter.get(
  "/salary-analysis",
  authMiddleware,
  permissionMiddleware("REPORTS_PAYROLL", "canView"),
  getSalaryDeductionAnalysis,
);

export default payrollReportRouter;
