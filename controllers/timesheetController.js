import {
  getMyTimesheetService,
  getMyTasksService,
  addTimesheetEntryService,
  updateTimesheetEntryService,
  deleteTimesheetEntryService,
  submitTimesheetService,
  getTeamTimesheetsService,
  getTeamMemberTimesheetService,
} from "../services/timesheetService.js";

export const getMyTimesheet = async (req, res) => {
  try {
    const { month, year } = req.query;

    const timesheet = await getMyTimesheetService(
      req.user._id,
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
    );

    res.status(200).json({
      success: true,
      data: timesheet,
      message: "Timesheet fetched successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const getMyTimesheetTasks = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const tasks = await getMyTasksService(req.user._id, startDate, endDate);

    res.status(200).json({
      success: true,
      data: tasks,
      message: "Timesheet tasks fetched successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const addTimesheetEntry = async (req, res) => {
  try {
    const result = await addTimesheetEntryService(req.user._id, req.body);

    res.status(201).json({
      success: true,
      data: result,
      message: "Timesheet entry added successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const updateTimesheetEntry = async (req, res) => {
  try {
    const result = await updateTimesheetEntryService(
      req.user._id,
      req.params.entryId,
      req.body,
    );

    res.status(200).json({
      success: true,
      data: result,
      message: "Timesheet entry updated successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const deleteTimesheetEntry = async (req, res) => {
  try {
    const result = await deleteTimesheetEntryService(
      req.user._id,
      req.params.entryId,
    );

    res.status(200).json({
      success: true,
      data: result,
      message: "Timesheet entry deleted successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const submitMyTimesheet = async (req, res) => {
  try {
    const { month, year } = req.body;

    const result = await submitTimesheetService(req.user._id, month, year);

    res.status(200).json({
      success: true,
      data: result,
      message: "Timesheet submitted successfully",
    });
  } catch (error) {
    let parsedError;

    try {
      parsedError = JSON.parse(error.message);
    } catch {
      parsedError = null;
    }

    if (parsedError?.mismatches) {
      return res.status(400).json({
        success: false,
        message: parsedError.message,
        data: {
          mismatches: parsedError.mismatches,
        },
      });
    }

    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const getTeamTimesheets = async (req, res) => {
  try {
    const { month, year } = req.query;

    const result = await getTeamTimesheetsService(
      req.user._id,
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
    );

    res.status(200).json({
      success: true,
      data: result,
      message: "Team timesheets fetched successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const getTeamMemberTimesheet = async (req, res) => {
  try {
    const { month, year } = req.query;

    const result = await getTeamMemberTimesheetService(
      req.user._id,
      req.params.employeeId,
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
    );

    res.status(200).json({
      success: true,
      data: result,
      message: "Employee timesheet fetched successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};
