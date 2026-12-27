import Notification from "../models/notificationModel.js";

export const sendNotification = async ({
  employee,
  type,
  title,
  message,
  referenceId = null,
  createdBy = null,
}) => {
  try {
    if (!employee) return null;

    return await Notification.create({
      employee,
      type,
      title,
      message,
      referenceId,
      createdBy,
    });
  } catch (error) {
    console.error("Notification Error:", error.message);
    return null;
  }
};

export const sendBulkNotifications = async ({
  employees,
  type,
  title,
  message,
  referenceId = null,
  createdBy = null,
}) => {
  try {
    const employeeIds = [
      ...new Set(
        (employees || [])
          .filter(Boolean)
          .map((employee) => employee.toString()),
      ),
    ];

    if (!employeeIds.length) return [];

    const notifications = employeeIds.map((employee) => ({
      employee,
      type,
      title,
      message,
      referenceId,
      createdBy,
    }));

    return await Notification.insertMany(notifications);
  } catch (error) {
    console.error("Bulk Notification Error:", error.message);
    return [];
  }
};
