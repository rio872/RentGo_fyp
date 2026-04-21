const mongoose = require("mongoose");

const DriverSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    age: {
      type: Number,
      required: true,
      min: 18,
    },
    experience: {
      type: Number,
      required: true,
      min: 0,
    },
    language: {
      type: [String],
      default: [],
    },
    rating: {
      type: Number,
      required: true,
      min: 0,
      max: 5,
    },
    extraCharge: {
      type: Number,
      required: true,
      min: 0,
    },
    availabilityStatus: {
      type: String,
      enum: ["available", "unavailable"],
      default: "available",
    },
    photoUrl: {
      type: String,
      default: "",
    },
    bio: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

module.exports =
  mongoose.models.Driver || mongoose.model("Driver", DriverSchema);
