import bcrypt from "bcryptjs";
import User from "../models/userModel.js";

export const getUsersForPasswordResetService = async () => {
  return await User.find({ isActive: true })
    .select("-password")
    .populate("role", "roleName roleCode")
    .populate("employee", "employeeCode firstName lastName")
    .sort({ createdAt: -1 });
};

export const resetUserPasswordService = async (userId, newPassword) => {
  const user = await User.findOne({
    _id: userId,
    isActive: true,
  });

  if (!user) {
    throw new Error("Active user not found");
  }

  user.password = await bcrypt.hash(newPassword, 10);

  await user.save();

  return {
    message: "User password reset successfully",
  };
};
