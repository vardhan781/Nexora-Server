import Employee from "../models/employeeModel.js";

export const getEmployeeByUser = async (userId) => {
  return Employee.findOne({
    user: userId,
    isActive: true,
  });
};

export const getEmployeeById = async (employeeId) => {
  return Employee.findOne({
    _id: employeeId,
    isActive: true,
  });
};

export const getEmployeeWithManager = async (userId) => {
  return Employee.findOne({
    user: userId,
    isActive: true,
  }).populate({
    path: "reportingManager",
    select: "firstName middleName lastName employeeCode user officialEmail",
  });
};

export const getEmployeeWithManagerAndShift = async (userId) => {
  return Employee.findOne({
    user: userId,
    isActive: true,
  })
    .populate("shift")
    .populate({
      path: "reportingManager",
      select: "firstName middleName lastName employeeCode user officialEmail",
    });
};

export const getReportingEmployees = async (managerId) => {
  return Employee.find({
    reportingManager: managerId,
    isActive: true,
  });
};

export const getEmployeeFullName = (employee) => {
  if (!employee) return "";

  return [employee.firstName, employee.middleName, employee.lastName]
    .filter(Boolean)
    .join(" ");
};
