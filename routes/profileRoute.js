import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import { getMyProfileController } from "../controllers/profileController.js";

const profileRouter = express.Router();

profileRouter.get("/me", authMiddleware, getMyProfileController);

export default profileRouter;
