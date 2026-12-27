import mongoose from "mongoose";

import LeaveRequest from "../models/leaveRequestModel.js";
import LeaveBalance from "../models/leaveBalanceModel.js";
import RequestStatus from "../models/requestStatusModel.js";
import Employee from "../models/employeeModel.js";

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

  return request;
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

  return request;
};
