import mongoose from "mongoose";

import LeaveRequest from "../models/leaveRequestModel.js";
import LeaveBalance from "../models/leaveBalanceModel.js";
import RequestStatus from "../models/requestStatusModel.js";
import Employee from "../models/employeeModel.js";

import { sendEmail } from "./emailService.js";

const getFullName = (employee) => {
  return [employee?.firstName, employee?.middleName, employee?.lastName]
    .filter(Boolean)
    .join(" ");
};

const formatLeaveDate = (date) => {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(date));
};

const sendLeaveDecisionEmail = async (leaveRequestId, template, subject) => {
  try {
    const request = await LeaveRequest.findOne({
      _id: leaveRequestId,
      isActive: true,
    })
      .populate({
        path: "employee",
        select: "firstName middleName lastName employeeCode officialEmail",
      })
      .populate({
        path: "leaveType",
        select: "name",
      })
      .populate({
        path: "approvedBy",
        select: "firstName middleName lastName",
      })
      .populate("requestStatus");

    if (!request) {
      console.warn(
        `Leave decision email skipped: request ${leaveRequestId} not found.`,
      );
      return null;
    }

    const employee = request.employee;

    if (!employee?.officialEmail) {
      console.warn(
        `Leave decision email skipped: official email not available for ${employee?.employeeCode || leaveRequestId}.`,
      );
      return request;
    }

    const emailResult = await sendEmail({
      to: employee.officialEmail,
      subject,
      template,
      data: {
        employeeName: getFullName(employee),
        employeeCode: employee.employeeCode,
        leaveType: request.leaveType?.name || "Leave",
        fromDate: formatLeaveDate(request.fromDate),
        toDate: formatLeaveDate(request.toDate),
        totalDays: request.totalDays,
        approvedBy: getFullName(request.approvedBy),
        approvedAt: formatLeaveDate(request.approvedAt),
        approvalRemarks: request.approvalRemarks || "",
      },
    });

    if (!emailResult.success) {
      console.error(
        "Leave decision email could not be sent:",
        emailResult.message,
      );
    }

    return request;
  } catch (error) {
    console.error("Leave decision email error:", error);
    return null;
  }
};

export const getPendingLeaveRequestsService = async (userId) => {
  const manager = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!manager) {
    throw new Error("Employee not found.");
  }

  const employees = await Employee.find({
    reportingManager: manager._id,
    isActive: true,
  }).select("_id");

  const employeeIds = employees.map((employee) => employee._id);

  const pendingStatus = await RequestStatus.findOne({
    code: "PENDING",
    isActive: true,
  });

  if (!pendingStatus) {
    throw new Error("Pending status not found.");
  }

  return await LeaveRequest.find({
    employee: { $in: employeeIds },
    requestStatus: pendingStatus._id,
    isActive: true,
  })
    .populate("employee")
    .populate("leaveType")
    .populate("requestStatus")
    .sort({ createdAt: -1 });
};

export const approveLeaveRequestService = async (
  leaveRequestId,
  remarks,
  userId,
) => {
  const session = await mongoose.startSession();

  let request;

  try {
    session.startTransaction();

    const manager = await Employee.findOne({
      user: userId,
      isActive: true,
    }).session(session);

    if (!manager) {
      throw new Error("Employee not found.");
    }

    const foundRequest = await LeaveRequest.findOne({
      _id: leaveRequestId,
      isActive: true,
    })
      .populate("requestStatus")
      .session(session);

    if (!foundRequest) {
      throw new Error("Leave request not found.");
    }

    const employee = await Employee.findOne({
      _id: foundRequest.employee,
      reportingManager: manager._id,
      isActive: true,
    }).session(session);

    if (!employee) {
      throw new Error("You are not allowed to approve this leave request.");
    }

    if (foundRequest.requestStatus.code !== "PENDING") {
      throw new Error("Only pending requests can be approved.");
    }

    const approvedStatus = await RequestStatus.findOne({
      code: "APPROVED",
      isActive: true,
    }).session(session);

    if (!approvedStatus) {
      throw new Error("Approved status not found.");
    }

    const year = new Date(foundRequest.fromDate).getFullYear();

    const leaveBalance = await LeaveBalance.findOne({
      employee: foundRequest.employee,
      leaveType: foundRequest.leaveType,
      year,
      isActive: true,
    }).session(session);

    if (!leaveBalance) {
      throw new Error("Leave balance not found.");
    }

    const availableDays = leaveBalance.allocatedDays - leaveBalance.usedDays;

    if (availableDays < foundRequest.totalDays) {
      throw new Error("Insufficient leave balance.");
    }

    leaveBalance.usedDays += foundRequest.totalDays;
    leaveBalance.updatedBy = userId;

    await leaveBalance.save({ session });

    foundRequest.requestStatus = approvedStatus._id;
    foundRequest.approvedBy = manager._id;
    foundRequest.approvedAt = new Date();
    foundRequest.approvalRemarks = remarks || "";
    foundRequest.updatedBy = userId;

    await foundRequest.save({ session });

    await session.commitTransaction();

    request = foundRequest;
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    throw error;
  } finally {
    await session.endSession();
  }

  const updatedRequest = await sendLeaveDecisionEmail(
    leaveRequestId,
    "leave/leaveApproved",
    "Your Leave Request Has Been Approved",
  );

  return updatedRequest || request;
};

export const rejectLeaveRequestService = async (
  leaveRequestId,
  remarks,
  userId,
) => {
  const manager = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!manager) {
    throw new Error("Employee not found.");
  }

  const request = await LeaveRequest.findOne({
    _id: leaveRequestId,
    isActive: true,
  }).populate("requestStatus");

  if (!request) {
    throw new Error("Leave request not found.");
  }

  const employee = await Employee.findOne({
    _id: request.employee,
    reportingManager: manager._id,
    isActive: true,
  });

  if (!employee) {
    throw new Error("You are not allowed to reject this leave request.");
  }

  if (request.requestStatus.code !== "PENDING") {
    throw new Error("Only pending requests can be rejected.");
  }

  const rejectedStatus = await RequestStatus.findOne({
    code: "REJECTED",
    isActive: true,
  });

  if (!rejectedStatus) {
    throw new Error("Rejected status not found.");
  }

  request.requestStatus = rejectedStatus._id;
  request.approvedBy = manager._id;
  request.approvedAt = new Date();
  request.approvalRemarks = remarks || "";
  request.updatedBy = userId;

  await request.save();

  const updatedRequest = await sendLeaveDecisionEmail(
    leaveRequestId,
    "leave/leaveRejected",
    "Update on Your Leave Request",
  );

  return updatedRequest || request;
};
