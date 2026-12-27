import Notification from "../models/notificationModel.js";
import Employee from "../models/employeeModel.js";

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

export const getMyNotificationsService = async (userId) => {
  const employee = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!employee) {
    throw new Error("Employee not found.");
  }

  return await Notification.find({
    employee: employee._id,
    isActive: true,
  }).sort({
    createdAt: -1,
  });
};

export const getUnreadNotificationCountService = async (userId) => {
  const employee = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!employee) {
    throw new Error("Employee not found.");
  }

  return await Notification.countDocuments({
    employee: employee._id,
    isRead: false,
    isActive: true,
  });
};

export const markNotificationAsReadService = async (id, userId) => {
  const employee = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!employee) {
    throw new Error("Employee not found.");
  }

  const notification = await Notification.findOne({
    _id: id,
    employee: employee._id,
    isActive: true,
  });

  if (!notification) {
    throw new Error("Notification not found.");
  }

  if (!notification.isRead) {
    notification.isRead = true;
    notification.readAt = new Date();
    notification.updatedBy = userId;

    await notification.save();
  }

  return notification;
};

export const markAllNotificationsAsReadService = async (userId) => {
  const employee = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!employee) {
    throw new Error("Employee not found.");
  }

  await Notification.updateMany(
    {
      employee: employee._id,
      isRead: false,
      isActive: true,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
        updatedBy: userId,
      },
    },
  );

  return true;
};

export const deleteNotificationService = async (id, userId) => {
  const employee = await Employee.findOne({
    user: userId,
    isActive: true,
  });

  if (!employee) {
    throw new Error("Employee not found.");
  }

  const notification = await Notification.findOne({
    _id: id,
    employee: employee._id,
    isActive: true,
  });

  if (!notification) {
    throw new Error("Notification not found.");
  }

  notification.isActive = false;
  notification.updatedBy = userId;

  await notification.save();

  return true;
};
