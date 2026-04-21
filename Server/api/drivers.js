const express = require("express");
const Driver = require("../models/Driver");
const { ensureSampleDrivers } = require("../utils/driverSeed");

const router = express.Router();

function normalizeDriverPayload(body = {}) {
  const rawLanguages = Array.isArray(body.language)
    ? body.language
    : String(body.language || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

  return {
    name: String(body.name || "").trim(),
    age: Number(body.age),
    experience: Number(body.experience),
    language: rawLanguages,
    rating: Number(body.rating),
    extraCharge: Number(body.extraCharge),
    availabilityStatus:
      String(body.availabilityStatus || "available").trim().toLowerCase() ===
      "unavailable"
        ? "unavailable"
        : "available",
    photoUrl: String(body.photoUrl || "").trim(),
    bio: String(body.bio || "").trim(),
  };
}

function validateDriverPayload(payload = {}) {
  if (!payload.name) {
    return "Driver name is required.";
  }

  if (!Number.isFinite(payload.age) || payload.age < 18) {
    return "Driver age must be a valid number and at least 18.";
  }

  if (!Number.isFinite(payload.experience) || payload.experience < 0) {
    return "Experience must be a valid number.";
  }

  if (!Array.isArray(payload.language) || payload.language.length === 0) {
    return "At least one language is required.";
  }

  if (!Number.isFinite(payload.rating) || payload.rating < 0 || payload.rating > 5) {
    return "Rating must be between 0 and 5.";
  }

  if (!Number.isFinite(payload.extraCharge) || payload.extraCharge < 0) {
    return "Extra charge must be a valid positive number.";
  }

  if (!payload.photoUrl) {
    return "Driver photo URL is required.";
  }

  return "";
}

router.get("/", async (_req, res) => {
  try {
    await ensureSampleDrivers();

    const drivers = await Driver.find({ availabilityStatus: "available" })
      .sort({ rating: -1, experience: -1, createdAt: 1 })
      .limit(5);

    return res.status(200).json({
      success: true,
      count: drivers.length,
      drivers,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch drivers right now.",
    });
  }
});

router.get("/admin/all", async (_req, res) => {
  try {
    await ensureSampleDrivers();

    const drivers = await Driver.find().sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: drivers.length,
      drivers,
    });
  } catch (_error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch driver records.",
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const driver = await Driver.findById(req.params.id);

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Driver not found.",
      });
    }

    return res.status(200).json({
      success: true,
      driver,
    });
  } catch (_error) {
    return res.status(400).json({
      success: false,
      message: "Invalid driver identifier.",
    });
  }
});

router.post("/", async (req, res) => {
  try {
    const payload = normalizeDriverPayload(req.body);
    const validationMessage = validateDriverPayload(payload);

    if (validationMessage) {
      return res.status(400).json({
        success: false,
        message: validationMessage,
      });
    }

    const driver = await Driver.create(payload);

    return res.status(201).json({
      success: true,
      message: "Driver created successfully.",
      driver,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to create driver.",
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const payload = normalizeDriverPayload(req.body);
    const validationMessage = validateDriverPayload(payload);

    if (validationMessage) {
      return res.status(400).json({
        success: false,
        message: validationMessage,
      });
    }

    const driver = await Driver.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Driver not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Driver updated successfully.",
      driver,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to update driver.",
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const driver = await Driver.findByIdAndDelete(req.params.id);

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Driver not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Driver deleted successfully.",
    });
  } catch (_error) {
    return res.status(500).json({
      success: false,
      message: "Unable to delete driver.",
    });
  }
});

module.exports = router;
