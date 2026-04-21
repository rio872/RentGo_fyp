//api/register.js
const express = require("express");
const bcrypt = require("bcryptjs");
const { connectWithRetry, isDatabaseConnected } = require("../db");
const Users = require("../models/Users");
const { sendMail, resolveSupportEmail } = require("../utils/mail");

const router = express.Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COMMON_EMAIL_DOMAIN_TYPOS = {
  "gamil.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "hotnail.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotmail.co": "hotmail.com",
  "yaho.com": "yahoo.com",
  "yahoo.co": "yahoo.com",
  "outllok.com": "outlook.com",
  "outlok.com": "outlook.com",
  "outlook.co": "outlook.com",
};

function validateRegistrationEmail(email) {
  if (!EMAIL_REGEX.test(email) || email.includes("..")) {
    return {
      valid: false,
      message: "Please enter a valid email address.",
    };
  }

  const parts = email.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      valid: false,
      message: "Please enter a valid email address.",
    };
  }

  const suggestedDomain = COMMON_EMAIL_DOMAIN_TYPOS[parts[1]];
  if (suggestedDomain) {
    return {
      valid: false,
      message: `Email domain looks incorrect. Did you mean ${parts[0]}@${suggestedDomain}?`,
    };
  }

  return { valid: true };
}

function buildSignupCongratulationsEmail(account) {
  const supportEmail = resolveSupportEmail();
  const resolvedName = String(account?.name || "there").trim() || "there";
  const joinedAt = new Date().toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return {
    subject: "Congratulations! Your account has been created",
    text: [
      `Hi ${resolvedName},`,
      "",
      "Congratulations! Your account has been created successfully.",
      `Registration time: ${joinedAt}`,
      "",
      "We are excited to welcome you to the platform.",
      supportEmail ? `Need help? Contact us at ${supportEmail}.` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; padding: 32px; color: #0f172a;">
        <div style="border-radius: 24px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 12px 40px rgba(15, 23, 42, 0.08);">
          <div style="background: linear-gradient(135deg, #166534, #16a34a); padding: 32px; color: #ffffff;">
            <p style="margin: 0; font-size: 12px; letter-spacing: 0.28em; text-transform: uppercase; opacity: 0.8;">Welcome</p>
            <h1 style="margin: 12px 0 0; font-size: 28px; line-height: 1.2;">Congratulations, ${resolvedName}!</h1>
          </div>
          <div style="padding: 32px; background: #ffffff;">
            <p style="margin-top: 0; font-size: 16px; line-height: 1.7;">
              Your account has been created successfully and you are now ready to explore the platform.
            </p>
            <div style="margin: 24px 0; padding: 18px 20px; border-radius: 16px; background: #f0fdf4; border: 1px solid #bbf7d0;">
              <p style="margin: 0; font-size: 14px; color: #166534;"><strong>Registration time:</strong> ${joinedAt}</p>
            </div>
            <p style="margin-bottom: 0; font-size: 15px; line-height: 1.7;">
              Thank you for joining us.
              ${supportEmail ? ` If you need any help, contact us at <a href="mailto:${supportEmail}">${supportEmail}</a>.` : ""}
            </p>
          </div>
        </div>
      </div>
    `,
  };
}

async function sendSignupCongratulationsEmail(account) {
  if (!account?.email) {
    console.log(
      `[signup-mail] Skipped congratulations email because no email address was found for user ${account?._id || "unknown"}.`,
    );
    return;
  }

  const mailPayload = buildSignupCongratulationsEmail(account);

  console.log(
    `[signup-mail] Attempting congratulations email for ${account.email} (${account._id}).`,
  );

  await sendMail({
    to: account.email,
    subject: mailPayload.subject,
    text: mailPayload.text,
    html: mailPayload.html,
  });

  console.log(
    `[signup-mail] Congratulations email sent successfully to ${account.email} (${account._id}).`,
  );
}

router.post("/register", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const mobile =
    String(
      req.body.mobileno ||
      req.body.mobile ||
      req.body.mobileNo ||
      ""
    ).trim();
  const password = String(req.body.password || "");
  const role = req.body.role || "user";

  if (!name || !email || !mobile || !password) {
    return res.status(400).json({ message: "All fields are required." });
  }

  const emailValidation = validateRegistrationEmail(email);
  if (!emailValidation.valid) {
    return res.status(400).json({ message: emailValidation.message });
  }

  if (!["user", "staff", "admin"].includes(role)) {
    return res.status(400).json({ message: "Invalid role specified." });
  }

  if (!isDatabaseConnected()) {
    await connectWithRetry();
  }

  if (!isDatabaseConnected()) {
    return res.status(503).json({
      message: "Database is unavailable. Please try again later.",
    });
  }

  try {
    const existingUser = await Users.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const users = new Users({
      name,
      email,
      mobile,
      password: hashedPassword,
      role,
      status: "active",
    });

    await users.save();
    sendSignupCongratulationsEmail(users).catch((mailError) => {
      console.error(
        `[signup-mail] Failed to send congratulations email to ${users.email} (${users._id}): ${mailError.message}`,
      );
    });
    res.status(200).json({ message: "Registration successful." });
  } catch (error) {
    console.error("Error during registration: ", error);
    if (error?.code === 11000) {
      return res.status(409).json({
        message: "An account with this email already exists.",
      });
    }

    if (error?.name === "ValidationError") {
      return res.status(400).json({
        message: "Registration data is invalid.",
      });
    }

    res.status(500).json({ message: "Registration failed." });
  }
});

module.exports = router;
