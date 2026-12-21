import mongoose from "mongoose";
import Employee from "../models/employeeModel.js";

export const getReportEmployeeScope = async (user) => {
  const roleCode = user?.role?.roleCode;

  if (!roleCode) {
    throw new Error("User role not found.");
  }

  if (["SUPER_ADMIN", "ADMIN"].includes(roleCode)) {
    return {};
  }

  if (!user.employee) {
    throw new Error("Employee profile not linked to this user.");
  }

  const employeeObjectId = new mongoose.Types.ObjectId(
    user.employee.toString(),
  );

  const employeeIds = [employeeObjectId];
  const visitedIds = new Set([employeeObjectId.toString()]);

  let currentLevel = [employeeObjectId];

  while (currentLevel.length > 0) {
    const children = await Employee.find({
      reportingManager: { $in: currentLevel },
      isActive: true,
    })
      .select("_id")
      .lean();

    const nextLevel = [];

    for (const child of children) {
      const childId = child._id.toString();

      if (!visitedIds.has(childId)) {
        visitedIds.add(childId);
        employeeIds.push(child._id);
        nextLevel.push(child._id);
      }
    }

    currentLevel = nextLevel;
  }

  return {
    _id: { $in: employeeIds },
  };
};
