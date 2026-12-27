import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";

import {
  getMyNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
} from "../controllers/notificationController.js";

const notificationRouter = express.Router();

notificationRouter.get("/my", authMiddleware, getMyNotifications);

notificationRouter.get(
  "/unread-count",
  authMiddleware,
  getUnreadNotificationCount,
);

notificationRouter.patch(
  "/read-all",
  authMiddleware,
  markAllNotificationsAsRead,
);

notificationRouter.patch("/:id/read", authMiddleware, markNotificationAsRead);

notificationRouter.delete("/:id", authMiddleware, deleteNotification);

export default notificationRouter;
