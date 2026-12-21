import Employee from "../../models/employeeModel.js";

export const getReportEmployeeScope = async (user) => {
  const roleCode = user?.role?.roleCode;

  if (!roleCode) {
    throw new Error("User role not found");
  }

  if (["SUPER_ADMIN", "ADMIN"].includes(roleCode)) {
    return {};
  }

  if (!user.employee) {
    throw new Error("Employee profile not linked to this user");
  }

  const employeeId = user.employee;

  const employeeIds = [employeeId];

  const visitedIds = new Set([employeeId.toString()]);

  let currentLevel = [employeeId];

  while (currentLevel.length > 0) {
    const children = await Employee.find({
      reportingManager: {
        $in: currentLevel,
      },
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
    _id: {
      $in: employeeIds,
    },
  };
};

const getScopedEmployees = async (user) => {
  const scope = await getReportEmployeeScope(user);

  return Employee.find(scope)
    .populate("department", "name code")
    .populate("designation", "name code")
    .populate("employeeType", "name code")
    .populate("employeeStatus", "name code")
    .populate("reportingManager", "employeeCode firstName lastName")
    .sort({
      firstName: 1,
      lastName: 1,
    })
    .lean();
};

const getEmployeeName = (employee) => {
  return [employee.firstName, employee.middleName, employee.lastName]
    .filter(Boolean)
    .join(" ");
};

const getEmployeeSummary = (employees) => {
  return {
    totalEmployees: employees.length,

    activeRecords: employees.filter((employee) => employee.isActive).length,

    inactiveRecords: employees.filter((employee) => !employee.isActive).length,
  };
};

export const getEmployeeDirectoryReport = async (user) => {
  const employees = await getScopedEmployees(user);

  return {
    summary: getEmployeeSummary(employees),

    employees: employees.map((employee) => ({
      ...(employee.toObject?.() ?? employee),
      fullName: getEmployeeName(employee),
    })),
  };
};

export const getDepartmentWiseReport = async (user) => {
  const employees = await getScopedEmployees(user);

  const departmentMap = new Map();

  employees.forEach((employee) => {
    const departmentId = employee.department?._id?.toString() || "unassigned";

    if (!departmentMap.has(departmentId)) {
      departmentMap.set(departmentId, {
        departmentId: employee.department?._id || null,
        departmentName: employee.department?.name || "Unassigned",
        departmentCode: employee.department?.code || "",
        totalEmployees: 0,
        employees: [],
      });
    }

    const department = departmentMap.get(departmentId);

    department.totalEmployees += 1;

    department.employees.push({
      ...employee,
      fullName: getEmployeeName(employee),
    });
  });

  const departments = Array.from(departmentMap.values()).sort((a, b) =>
    a.departmentName.localeCompare(b.departmentName),
  );

  return {
    summary: {
      totalEmployees: employees.length,
      totalDepartments: departments.length,
    },

    departments,
  };
};

export const getEmployeeJoiningExitReport = async (user) => {
  const employees = await getScopedEmployees(user);

  const joiners = employees
    .filter((employee) => employee.joiningDate)
    .sort((a, b) => new Date(b.joiningDate) - new Date(a.joiningDate));

  const exits = employees
    .filter((employee) =>
      ["RESIGNED", "TERMINATED"].includes(employee.employeeStatus?.code),
    )
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  return {
    summary: {
      totalEmployees: employees.length,
      totalJoiners: joiners.length,
      totalExits: exits.length,

      resignedEmployees: exits.filter(
        (employee) => employee.employeeStatus?.code === "RESIGNED",
      ).length,

      terminatedEmployees: exits.filter(
        (employee) => employee.employeeStatus?.code === "TERMINATED",
      ).length,
    },

    joiners: joiners.map((employee) => ({
      ...employee,
      fullName: getEmployeeName(employee),
    })),

    exits: exits.map((employee) => ({
      ...employee,
      fullName: getEmployeeName(employee),
    })),

    exitDateAvailable: false,

    note: "Exit employees are identified using RESIGNED and TERMINATED statuses. Historical exit dates are not available because the employee model does not currently store an exit date.",
  };
};

export const getEmployeeStatusReport = async (user) => {
  const employees = await getScopedEmployees(user);

  const statusMap = new Map();

  employees.forEach((employee) => {
    const statusId = employee.employeeStatus?._id?.toString() || "unknown";

    if (!statusMap.has(statusId)) {
      statusMap.set(statusId, {
        statusId: employee.employeeStatus?._id || null,
        statusName: employee.employeeStatus?.name || "Unknown",
        statusCode: employee.employeeStatus?.code || "UNKNOWN",
        totalEmployees: 0,
      });
    }

    statusMap.get(statusId).totalEmployees += 1;
  });

  const statusSummary = Array.from(statusMap.values()).sort((a, b) =>
    a.statusName.localeCompare(b.statusName),
  );

  return {
    summary: {
      ...getEmployeeSummary(employees),
      statusGroups: statusSummary.length,
    },

    statusSummary,

    employees: employees.map((employee) => ({
      ...employee,
      fullName: getEmployeeName(employee),
    })),
  };
};
