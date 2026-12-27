import {
  getMyNotificationsService,
  getUnreadNotificationCountService,
  markNotificationAsReadService,
  markAllNotificationsAsReadService,
  deleteNotificationService,
} from "../services/notificationService.js";

export const getMyNotifications = async (req, res) => {
  try {
    const notifications = await getMyNotificationsService(req.user._id);

    res.status(200).json({
      success: true,
      data: notifications,
      message: "Notifications fetched successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getUnreadNotificationCount = async (req, res) => {
  try {
    const count = await getUnreadNotificationCountService(req.user._id);

    res.status(200).json({
      success: true,
      data: count,
      message: "Unread notification count fetched successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const markNotificationAsRead = async (req, res) => {
  try {
    const notification = await markNotificationAsReadService(
      req.params.id,
      req.user._id,
    );

    res.status(200).json({
      success: true,
      data: notification,
      message: "Notification marked as read successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const markAllNotificationsAsRead = async (req, res) => {
  try {
    await markAllNotificationsAsReadService(req.user._id);

    res.status(200).json({
      success: true,
      message: "All notifications marked as read successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const deleteNotification = async (req, res) => {
  try {
    await deleteNotificationService(req.params.id, req.user._id);

    res.status(200).json({
      success: true,
      message: "Notification deleted successfully",
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};
