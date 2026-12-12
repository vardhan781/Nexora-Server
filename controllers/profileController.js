import { getMyProfile } from "../services/profileService.js";

export const getMyProfileController = async (req, res) => {
  try {
    const profile = await getMyProfile(req.user._id);

    return res.status(200).json({
      success: true,
      message: "Profile fetched successfully",
      data: profile,
    });
  } catch (error) {
    const statusCode =
      error.message === "User not found" ||
      error.message === "Employee profile not found"
        ? 404
        : 500;

    return res.status(statusCode).json({
      success: false,
      message: error.message,
    });
  }
};
