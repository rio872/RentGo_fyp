//models/booking

const mongoose = require("mongoose");
const AutoIncrement = require("mongoose-sequence")(mongoose); // Import mongoose-sequence

const selectedDriverSchema = new mongoose.Schema(
  {
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Driver",
      required: false,
    },
    name: {
      type: String,
      default: null,
    },
    age: {
      type: Number,
      default: null,
    },
    experience: {
      type: Number,
      default: null,
    },
    language: {
      type: [String],
      default: [],
    },
    rating: {
      type: Number,
      default: null,
    },
    extraCharge: {
      type: Number,
      default: 0,
    },
    availabilityStatus: {
      type: String,
      default: "available",
    },
    photoUrl: {
      type: String,
      default: "",
    },
  },
  { _id: false },
);

const bookingSchema = new mongoose.Schema({
  listing_id: {
    type: Number,
    required: true,
  },
  user_id: {
    type: String,
    required: false,
  },
  car_id: {
    type: Number,
    required: true,
  },
  booking_start_date: {
    type: Date,
    required: true,
  },
  booking_end_date: {
    type: Date,
    required: true,
  },
  total_price: {
    type: mongoose.Types.Decimal128,
    required: true,
  },
  paid_price: {
    type: mongoose.Types.Decimal128,
    required: true,
  },
  booking_status: {
    type: String,
    enum: ["pending", "confirmed", "canceled", "completed"],
    default: "pending",
  },
  payment_status: {
    type: String,
    enum: ["pending", "paid", "failed"],
    default: "pending",
  },
  booking_id: {
    type: Number,
    unique: true, // Ensure the auto-generated booking_id is unique
  },
  transaction_id: {
    type: String,
    unique: true, // Ensure the auto-generated booking_id is unique
  },
  purpose: {
    type: String,

    required: true,
  },
  driverOption: {
    type: String,
    enum: ["with_driver", "without_driver"],
    default: "without_driver",
  },
  driverRequired: {
    type: Boolean,
    default: false,
  },
  selectedDriver: {
    type: selectedDriverSchema,
    default: null,
  },
  selectedDriverName: {
    type: String,
    default: null,
  },
  extraDriverCharge: {
    type: Number,
    default: 0,
  },
});

// Apply the auto-increment plugin to `booking_id` field
bookingSchema.plugin(AutoIncrement, { inc_field: "booking_id" });

module.exports = mongoose.model("Booking", bookingSchema);
