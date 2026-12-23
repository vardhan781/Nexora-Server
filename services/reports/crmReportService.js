import { DateTime } from "luxon";

import Lead from "../../models/leadModel.js";
import LeadStatus from "../../models/leadStatusModel.js";
import LeadSource from "../../models/leadSourceModel.js";
import Client from "../../models/clientModel.js";
import Employee from "../../models/employeeModel.js";

import { getReportEmployeeScope } from "../../utils/getReportEmployeeScope.js";
import { APP_TIMEZONE } from "../../utils/dateUtils.js";

const validatePeriod = (month, year) => {
  const parsedMonth = Number(month);
  const parsedYear = Number(year);

  if (
    !Number.isInteger(parsedMonth) ||
    parsedMonth < 1 ||
    parsedMonth > 12 ||
    !Number.isInteger(parsedYear) ||
    parsedYear < 2000 ||
    parsedYear > 2100
  ) {
    throw new Error("Please provide a valid month and year.");
  }

  const startDate = DateTime.fromObject(
    { year: parsedYear, month: parsedMonth, day: 1 },
    { zone: APP_TIMEZONE },
  ).startOf("day");

  const endDate = startDate.plus({ months: 1 });

  return {
    month: parsedMonth,
    year: parsedYear,
    startDate: startDate.toUTC().toJSDate(),
    endDate: endDate.toUTC().toJSDate(),
  };
};

const getScopedEmployees = async (user) => {
  const scope = await getReportEmployeeScope(user);

  return Employee.find({
    ...scope,
    isActive: true,
  })
    .select(
      "employeeCode firstName middleName lastName department designation reportingManager",
    )
    .populate("department", "name code")
    .populate("designation", "name code")
    .populate("reportingManager", "employeeCode firstName middleName lastName")
    .sort({ firstName: 1, lastName: 1 })
    .lean();
};

const getEmployeeName = (employee) => {
  if (!employee) return "Unknown Employee";

  return [employee.firstName, employee.middleName, employee.lastName]
    .filter(Boolean)
    .join(" ");
};

const getEmployeeDetails = (employee) => ({
  employeeId: employee?._id || null,
  employeeCode: employee?.employeeCode || "",
  employeeName: getEmployeeName(employee),
  department: employee?.department?.name || "",
  designation: employee?.designation?.name || "",
});

const getScopedEmployeeIds = (employees) =>
  employees.map((employee) => employee._id);

const getLeadPeriodFilter = (employeeIds, startDate, endDate) => ({
  assignedTo: { $in: employeeIds },
  isActive: true,
  createdAt: {
    $gte: startDate,
    $lt: endDate,
  },
});

const getPopulatedLeads = (filter) =>
  Lead.find(filter)
    .populate("leadStatus", "name code")
    .populate("leadSource", "name code")
    .populate("assignedTo", "employeeCode firstName middleName lastName")
    .populate("convertedClient", "clientCode companyName")
    .sort({ createdAt: -1 })
    .lean();

const getLeadStatusCode = (lead) => lead.leadStatus?.code || "UNKNOWN";

const getLeadDetails = (lead) => ({
  leadId: lead._id,
  leadCode: lead.leadCode,
  leadName: lead.leadName,
  companyName: lead.companyName || "",
  email: lead.email || "",
  mobileNumber: lead.mobileNumber || "",
  status: lead.leadStatus?.name || "Unknown",
  statusCode: getLeadStatusCode(lead),
  source: lead.leadSource?.name || "Unknown",
  sourceCode: lead.leadSource?.code || "UNKNOWN",
  assignedTo: lead.assignedTo
    ? {
        employeeId: lead.assignedTo._id,
        employeeCode: lead.assignedTo.employeeCode || "",
        employeeName: getEmployeeName(lead.assignedTo),
      }
    : null,
  convertedClient: lead.convertedClient
    ? {
        clientId: lead.convertedClient._id,
        clientCode: lead.convertedClient.clientCode,
        companyName: lead.convertedClient.companyName,
      }
    : null,
  createdAt: lead.createdAt,
});

// 1. Lead Status & Pipeline
export const getLeadPipelineReport = async (
  user,
  requestedMonth,
  requestedYear,
) => {
  const { month, year, startDate, endDate } = validatePeriod(
    requestedMonth,
    requestedYear,
  );

  const employees = await getScopedEmployees(user);
  const employeeIds = getScopedEmployeeIds(employees);

  if (!employeeIds.length) {
    return {
      month,
      year,
      summary: {
        totalLeads: 0,
        newLeads: 0,
        contactedLeads: 0,
        qualifiedLeads: 0,
        convertedLeads: 0,
        lostLeads: 0,
      },
      statusSummary: [],
      sourceSummary: [],
      employeeSummary: [],
      leads: [],
    };
  }

  const [leads, statuses, sources] = await Promise.all([
    getPopulatedLeads(getLeadPeriodFilter(employeeIds, startDate, endDate)),
    LeadStatus.find({ isActive: true })
      .select("name code")
      .sort({ name: 1 })
      .lean(),
    LeadSource.find({ isActive: true })
      .select("name code")
      .sort({ name: 1 })
      .lean(),
  ]);

  const statusSummary = statuses.map((status) => ({
    status: status.name,
    statusCode: status.code,
    totalLeads: leads.filter((lead) => getLeadStatusCode(lead) === status.code)
      .length,
  }));

  const sourceSummary = sources.map((source) => ({
    source: source.name,
    sourceCode: source.code,
    totalLeads: leads.filter((lead) => lead.leadSource?.code === source.code)
      .length,
  }));

  const employeeMap = new Map(
    employees.map((employee) => [
      employee._id.toString(),
      {
        ...getEmployeeDetails(employee),
        totalLeads: 0,
        convertedLeads: 0,
        lostLeads: 0,
      },
    ]),
  );

  leads.forEach((lead) => {
    const employeeId = lead.assignedTo?._id?.toString();
    const employee = employeeMap.get(employeeId);

    if (!employee) return;

    employee.totalLeads += 1;

    if (getLeadStatusCode(lead) === "CONVERTED") {
      employee.convertedLeads += 1;
    }

    if (getLeadStatusCode(lead) === "LOST") {
      employee.lostLeads += 1;
    }
  });

  const statusCount = (code) =>
    leads.filter((lead) => getLeadStatusCode(lead) === code).length;

  return {
    month,
    year,
    summary: {
      totalLeads: leads.length,
      newLeads: statusCount("NEW"),
      contactedLeads: statusCount("CONTACTED"),
      qualifiedLeads: statusCount("QUALIFIED"),
      convertedLeads: statusCount("CONVERTED"),
      lostLeads: statusCount("LOST"),
    },
    statusSummary,
    sourceSummary,
    employeeSummary: Array.from(employeeMap.values()),
    leads: leads.map(getLeadDetails),
  };
};

// 2. Lead Conversion
export const getLeadConversionReport = async (
  user,
  requestedMonth,
  requestedYear,
) => {
  const { month, year, startDate, endDate } = validatePeriod(
    requestedMonth,
    requestedYear,
  );

  const employees = await getScopedEmployees(user);
  const employeeIds = getScopedEmployeeIds(employees);

  if (!employeeIds.length) {
    return {
      month,
      year,
      summary: {
        totalLeads: 0,
        convertedLeads: 0,
        lostLeads: 0,
        conversionRate: 0,
      },
      employeeSummary: [],
      convertedLeads: [],
    };
  }

  const leads = await getPopulatedLeads(
    getLeadPeriodFilter(employeeIds, startDate, endDate),
  );

  const convertedLeads = leads.filter(
    (lead) => getLeadStatusCode(lead) === "CONVERTED" && lead.convertedClient,
  );

  const lostLeads = leads.filter((lead) => getLeadStatusCode(lead) === "LOST");

  const employeeMap = new Map(
    employees.map((employee) => [
      employee._id.toString(),
      {
        ...getEmployeeDetails(employee),
        totalLeads: 0,
        convertedLeads: 0,
        lostLeads: 0,
        conversionRate: 0,
      },
    ]),
  );

  leads.forEach((lead) => {
    const employeeId = lead.assignedTo?._id?.toString();
    const employee = employeeMap.get(employeeId);

    if (!employee) return;

    employee.totalLeads += 1;

    if (getLeadStatusCode(lead) === "CONVERTED") {
      employee.convertedLeads += 1;
    }

    if (getLeadStatusCode(lead) === "LOST") {
      employee.lostLeads += 1;
    }
  });

  employeeMap.forEach((employee) => {
    employee.conversionRate = employee.totalLeads
      ? Number(
          ((employee.convertedLeads / employee.totalLeads) * 100).toFixed(2),
        )
      : 0;
  });

  return {
    month,
    year,
    summary: {
      totalLeads: leads.length,
      convertedLeads: convertedLeads.length,
      lostLeads: lostLeads.length,
      conversionRate: leads.length
        ? Number(((convertedLeads.length / leads.length) * 100).toFixed(2))
        : 0,
    },
    employeeSummary: Array.from(employeeMap.values()),
    convertedLeads: convertedLeads.map(getLeadDetails),
  };
};

// 3. Client Assignment
export const getClientAssignmentReport = async (user) => {
  const employees = await getScopedEmployees(user);
  const employeeIds = getScopedEmployeeIds(employees);

  const isCompanyWide = ["SUPER_ADMIN", "ADMIN"].includes(user?.role?.roleCode);

  if (!employeeIds.length) {
    return {
      summary: {
        totalClients: 0,
        assignedClients: 0,
        unassignedClients: 0,
      },
      employeeSummary: [],
      unassignedClients: [],
      clients: [],
    };
  }

  const clientFilter = {
    isActive: true,
    ...(isCompanyWide ? {} : { assignedTo: { $in: employeeIds } }),
  };

  const clients = await Client.find(clientFilter)
    .populate("assignedTo", "employeeCode firstName middleName lastName")
    .sort({ companyName: 1 })
    .lean();

  const employeeMap = new Map(
    employees.map((employee) => [
      employee._id.toString(),
      {
        ...getEmployeeDetails(employee),
        totalClients: 0,
      },
    ]),
  );

  let unassignedCount = 0;

  clients.forEach((client) => {
    if (!client.assignedTo) {
      unassignedCount += 1;
      return;
    }

    const employee = employeeMap.get(client.assignedTo._id.toString());

    if (employee) {
      employee.totalClients += 1;
    }
  });

  const assignedClients = clients.filter((client) => client.assignedTo);

  const unassignedClients = clients.filter((client) => !client.assignedTo);

  return {
    summary: {
      totalClients: clients.length,
      assignedClients: assignedClients.length,
      unassignedClients: unassignedCount,
    },
    employeeSummary: Array.from(employeeMap.values()),
    unassignedClients: unassignedClients.map((client) => ({
      clientId: client._id,
      clientCode: client.clientCode,
      companyName: client.companyName,
      contactPerson: client.contactPerson || "",
      email: client.email || "",
      mobileNumber: client.mobileNumber || "",
    })),
    clients: clients.map((client) => ({
      clientId: client._id,
      clientCode: client.clientCode,
      companyName: client.companyName,
      contactPerson: client.contactPerson || "",
      email: client.email || "",
      mobileNumber: client.mobileNumber || "",
      assignedTo: client.assignedTo
        ? {
            employeeId: client.assignedTo._id,
            employeeCode: client.assignedTo.employeeCode || "",
            employeeName: getEmployeeName(client.assignedTo),
          }
        : null,
      createdAt: client.createdAt,
    })),
  };
};
