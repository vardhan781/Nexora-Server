import {
  getUsersForPasswordResetService,
  resetUserPasswordService,
} from "../services/userPasswordService.js";

export const getUsersForPasswordResetController = async (req, res) => {
  try {
    const users = await getUsersForPasswordResetService();

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const resetUserPasswordController = async (req, res) => {
  try {
    const { userId } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || !newPassword.trim()) {
      return res.status(400).json({
        success: false,
        message: "New password is required",
      });
    }

    const result = await resetUserPasswordService(userId, newPassword);

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};
