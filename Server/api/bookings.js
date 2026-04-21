const express = require("express");
const router = express.Router();
const Booking = require("../models/Booking");
const User = require("../models/Users"); // Adjust path as needed
const Driver = require("../models/Driver");
// Fetch bookings for a specific user
const CarListing = require("../models/CarListing"); // Adjust path as needed
const ServiceBooking = require("../models/serviceBooking");
const {
  authenticateAccessToken,
  extractAccessToken,
} = require("../middleware/auth");
const { verifyAccessToken } = require("../utils/token");
const {
  extractBidIntentFromPayload,
  verifyAcceptedBidAccess,
} = require("../utils/bidApproval");

const db = require("../db");
const { ObjectId } = require("mongodb");

function normalizeDriverOption(value) {
  const normalizedValue = String(value || "without_driver")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");

  return normalizedValue === "with_driver" ? "with_driver" : "without_driver";
}

async function resolveDriverSelection({
  driverOption,
  selectedDriverId,
  selectedDriver,
}) {
  const normalizedDriverOption = normalizeDriverOption(driverOption);
  const driverRequired = normalizedDriverOption === "with_driver";

  if (!driverRequired) {
    return {
      driverOption: "without_driver",
      driverRequired: false,
      selectedDriver: null,
      selectedDriverName: null,
      extraDriverCharge: 0,
    };
  }

  const resolvedDriverId =
    selectedDriverId || selectedDriver?.driverId || selectedDriver?._id;

  if (!resolvedDriverId) {
    const error = new Error("A driver selection is required for this rental.");
    error.statusCode = 400;
    throw error;
  }

  const driver = await Driver.findById(resolvedDriverId);

  if (!driver) {
    const error = new Error("Selected driver could not be found.");
    error.statusCode = 404;
    throw error;
  }

  if (driver.availabilityStatus !== "available") {
    const error = new Error("Selected driver is not available right now.");
    error.statusCode = 400;
    throw error;
  }

  return {
    driverOption: "with_driver",
    driverRequired: true,
    selectedDriver: {
      driverId: driver._id,
      name: driver.name,
      age: driver.age,
      experience: driver.experience,
      language: driver.language || [],
      rating: driver.rating,
      extraCharge: driver.extraCharge,
      availabilityStatus: driver.availabilityStatus,
      photoUrl: driver.photoUrl || "",
    },
    selectedDriverName: driver.name,
    extraDriverCharge: Number(driver.extraCharge || 0),
  };
}

function getAuthenticatedUserIdFromRequest(req) {
  const token = extractAccessToken(req);

  if (!token) {
    return null;
  }

  try {
    return verifyAccessToken(token).id;
  } catch (_error) {
    return null;
  }
}

// Create a new booking
router.post("/", authenticateAccessToken, async (req, res) => {
  const {
    listing_id,
    user_id,
    car_id,
    booking_start_date,
    booking_end_date,
    total_price,
    paid_price,
    booking_status,
    payment_status,
    transaction_id,
    purpose,
    driverOption,
    selectedDriverId,
    selectedDriver,
  } = req.body;

  // Validate the required fields
  if (
    !listing_id ||
    !user_id ||
    !car_id ||
    !booking_start_date ||
    !booking_end_date ||
    !total_price ||
    !paid_price ||
    !booking_status ||
    !payment_status ||
    !transaction_id
  ) {
    return res.status(400).json({
      message:
        "Missing required fields: listing_id, user_id, car_id, booking_start_date, booking_end_date, total_price, paid_price, transaction_id",
    });
  }

  try {
    if (String(req.auth?.id || "") !== String(user_id || "")) {
      return res.status(403).json({
        message: "You can only create bookings for your own account.",
      });
    }

    const bidIntent = extractBidIntentFromPayload(req.body);

    if (bidIntent.wantsBidValidation) {
      const authenticatedUserId = getAuthenticatedUserIdFromRequest(req);

      if (!authenticatedUserId) {
        return res.status(401).json({
          flag: "0",
          message:
            "Authentication is required to create a booking with an approved bid.",
        });
      }

      if (String(authenticatedUserId) !== String(user_id)) {
        return res.status(403).json({
          flag: "0",
          message: "Approved bid access does not belong to this user.",
        });
      }

      const bidApproval = await verifyAcceptedBidAccess({
        userId: authenticatedUserId,
        listingIdentifier: bidIntent.listingIdentifier || listing_id || car_id,
        mode: bidIntent.mode || purpose,
        expectedAmount: bidIntent.requestedPrice,
      });

      if (!bidApproval.ok) {
        return res.status(bidApproval.statusCode).json({
          flag: "0",
          message: bidApproval.message,
        });
      }
    }

    const resolvedDriverSelection = await resolveDriverSelection({
      driverOption,
      selectedDriverId,
      selectedDriver,
    });

    const newBooking = new Booking({
      listing_id,
      user_id,
      car_id,
      booking_start_date,
      booking_end_date,
      total_price,
      paid_price,
      transaction_id,
      booking_status: "pending",
      payment_status: "pending",
      purpose,
      ...resolvedDriverSelection,
    });

    const result = await newBooking.save();
    res.status(201).json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
});

router.get("/", async (req, res) => {
  try {
    // Fetch all bookings using Mongoose's `find()` method
    const bookings = await Booking.find();
    const bookingsWithUserDetails = await Promise.all(
      bookings.map(async (booking) => {
        const [carDetails, userDetails] = await Promise.all([
          CarListing.findOne(
            { listing_id: booking.car_id },
            "model fuelType carType"
          ),
          User.findOne({ _id: booking.user_id }, "name email"), // 📌 Fetch user's name and email
        ]);

        return {
          ...booking.toObject(),
          carDetails: carDetails || {},
          userDetails: userDetails || {},
        };
      })
    );

    res.status(200).json(bookingsWithUserDetails); // Return the fetched bookings as JSON
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/uid/", async (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res
      .status(400)
      .json({ message: "Missing required query parameter: user_id" });
  }

  try {
    const bookings = await Booking.find({ user_id });

    if (!bookings.length) {
      return res
        .status(404)
        .json({ message: "No bookings found for the specified user" });
    }

    const enrichedBookings = await Promise.all(
      bookings.map(async (booking) => {
        const carDetails = await CarListing.findOne(
          { listing_id: booking.car_id }, // 🔁 Match car_id with listing_id
          "model fuelType carType"
        );

        return {
          ...booking.toObject(),
          carDetails: carDetails || {},
        };
      })
    );

    res.json(enrichedBookings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

router.get("/uid/booking", async (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res
      .status(400)
      .json({ message: "Missing required query parameter: user_id" });
  }

  try {
    const bookings = await Booking.find({ user_id }).sort({ createdAt: -1 });

    const enrichedBookings = await Promise.all(
      bookings.map(async (booking) => {
        const possibleListingIds = [booking.listing_id, booking.car_id]
          .filter((value) => value !== undefined && value !== null && value !== "")
          .map((value) => Number(value))
          .filter((value) => Number.isFinite(value));

        let carDetails = null;

        if (possibleListingIds.length > 0) {
          carDetails = await CarListing.findOne(
            { listing_id: { $in: possibleListingIds } },
            "make model year fuelType carType transmission location images"
          ).lean();
        }

        return {
          ...booking.toObject(),
          carDetails: carDetails || null,
        };
      })
    );

    return res.status(200).json(enrichedBookings);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});


// Fetch a booking by booking_id
router.get("/:id", async (req, res) => {
  try {
    const booking = await Booking.findOne({ booking_id: req.params.id });

    if (!booking) return res.status(404).json({ message: "Booking not found" });

    res.json(booking);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update a booking by booking_id
router.put("/:id", async (req, res) => {
  try {
    const driverSelectionUpdate = req.body.driverOption
      ? await resolveDriverSelection({
          driverOption: req.body.driverOption,
          selectedDriverId: req.body.selectedDriverId,
          selectedDriver: req.body.selectedDriver,
        })
      : {};

    const updatedBooking = await Booking.findOneAndUpdate(
      { booking_id: req.params.id },
      { $set: { ...req.body, ...driverSelectionUpdate } },
      { new: true }
    );

    if (!updatedBooking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    res.json(updatedBooking);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Delete a booking by booking_id
router.delete("/:id", async (req, res) => {
  try {
    const deletedBooking = await Booking.findOneAndDelete({
      booking_id: req.params.id,
    });

    if (!deletedBooking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    res.json({ message: "Booking deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

//service booking part
// Create a new service booking
router.post("/bookServicing", async (req, res) => {
  const {
    userId,
    fullName,
    contactNumber,
    email,
    vehicleBrand,
    vehicleModel,
    licensePlate,
    preferredDate,
    preferredTime,
    serviceType,
    additionalNotes,
  } = req.body;

  // Validate required fields
  if (
    !userId ||
    !fullName ||
    !contactNumber ||
    !vehicleBrand ||
    !vehicleModel ||
    !licensePlate ||
    !preferredDate ||
    !preferredTime ||
    !serviceType
  ) {
    return res.status(400).json({
      message:
        "Missing required fields. Please ensure all fields are filled correctly.",
    });
  }

  try {
    const newServiceBooking = new ServiceBooking({
      userId,
      fullName,
      contactNumber,
      email,
      vehicleBrand,
      vehicleModel,
      licensePlate,
      preferredDate,
      preferredTime,
      serviceType,
      additionalNotes,
      status: "Pending", // Default
    });

    const result = await newServiceBooking.save();

    res.status(201).json({
      message: "Service booking created successfully",
      booking: result,
    });
  } catch (err) {
    console.error("Error creating service booking:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

// Example Express route for fetching service bookings
router.get("/ViewServiceBookings/:booking_id", async (req, res) => {
  try {
    const bookings = await ServiceBooking.find(); // Fetch all bookings

    if (!bookings || bookings.length === 0) {
      return res.status(404).json({ message: "No service bookings found." });
    }

    // Fetch user details for each booking
    const bookingsWithUserDetails = await Promise.all(
      bookings.map(async (booking) => {
        const user = await User.findById(booking.userId).select("name email");
        return {
          ...booking.toObject(),
          userDetails: user || {},
        };
      })
    );

    res.json(bookingsWithUserDetails);
  } catch (err) {
    console.error("Error fetching bookings:", err);
    res.status(500).json({ error: "Unable to fetch service bookings" });
  }
});

// Route to fetch service bookings for a particular user
router.get("/ViewServiceBookings/user/:userId", async (req, res) => {
  const { userId } = req.params;

  try {
    const bookings = await ServiceBooking.find({ userId }); // Filter by user_id

    if (!bookings || bookings.length === 0) {
      return res
        .status(404)
        .json({ message: "No service bookings found for this user." });
    }

    res.status(200).json(bookings);
  } catch (err) {
    console.error("Error fetching service bookings:", err);
    res.status(500).json({ error: "Unable to fetch service bookings" });
  }
});

module.exports = router;
