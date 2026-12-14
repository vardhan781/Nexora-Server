import mongoose from "mongoose";

const attendanceSchedulerSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "ATTENDANCE_SCHEDULER",
    },
    lastProcessedDate: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

const AttendanceScheduler = mongoose.model(
  "AttendanceScheduler",
  attendanceSchedulerSchema,
);

export default AttendanceScheduler;
