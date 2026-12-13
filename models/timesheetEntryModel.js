import mongoose from "mongoose";

const timesheetEntrySchema = new mongoose.Schema(
  {
    timesheet: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Timesheet",
      required: true,
      index: true,
    },

    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },

    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },

    date: {
      type: Date,
      required: true,
    },

    durationMinutes: {
      type: Number,
      required: true,
      min: 1,
    },

    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
  },
);

const TimesheetEntry = mongoose.model("TimesheetEntry", timesheetEntrySchema);

export default TimesheetEntry;
