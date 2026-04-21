const express = require("express");
const bcrypt = require("bcryptjs");
const { isDatabaseConnected } = require("../db");
const Users = require("../models/Users");
const Admin = require("../models/Admin");
const { authenticateAccessToken } = require("../middleware/auth");
const { sendMail, resolveSupportEmail } = require("../utils/mail");
const {
  REFRESH_COOKIE_NAME,
  buildAuthPayload,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  setAccessTokenCookie,
  clearAccessTokenCookie,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
} = require("../utils/token");

const router = express.Router();

function ensureDatabaseConnection(res) {
  if (isDatabaseConnected()) {
    return true;
  }

  res.status(503).json({
    flag: "0",
    message: "Database is unavailable. Please try again later.",
  });
  return false;
}

function sanitizeAccount(account, accountType) {
  return {
    id: account._id,
    name: account.name,
    email: account.email,
    role: account.role || (accountType === "admin" ? "admin" : "user"),
    accountType,
    profileImage: account.profileImage || null,
  };
}

function getModelByAccountType(accountType) {
  return accountType === "admin" ? Admin : Users;
}

function buildLoginCongratulationsEmail(account) {
  const supportEmail = resolveSupportEmail();
  const resolvedName = String(account?.name || "there").trim() || "there";
  const loginTime = new Date().toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return {
    subject: "Congratulations! You have logged in successfully",
    text: [
      `Hi ${resolvedName},`,
      "",
      "Congratulations! You have successfully logged in to the platform.",
      `Login time: ${loginTime}`,
      "",
      "We are happy to have you back. Enjoy exploring the platform.",
      supportEmail ? `Need help? Contact us at ${supportEmail}.` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; padding: 32px; color: #0f172a;">
        <div style="border-radius: 24px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 12px 40px rgba(15, 23, 42, 0.08);">
          <div style="background: linear-gradient(135deg, #0f172a, #1d4ed8); padding: 32px; color: #ffffff;">
            <p style="margin: 0; font-size: 12px; letter-spacing: 0.28em; text-transform: uppercase; opacity: 0.8;">Login Alert</p>
            <h1 style="margin: 12px 0 0; font-size: 28px; line-height: 1.2;">Congratulations, ${resolvedName}!</h1>
          </div>
          <div style="padding: 32px; background: #ffffff;">
            <p style="margin-top: 0; font-size: 16px; line-height: 1.7;">
              You have successfully logged in to your account. We are happy to see you back on the platform.
            </p>
            <div style="margin: 24px 0; padding: 18px 20px; border-radius: 16px; background: #eff6ff; border: 1px solid #bfdbfe;">
              <p style="margin: 0; font-size: 14px; color: #1e3a8a;"><strong>Login time:</strong> ${loginTime}</p>
            </div>
            <p style="margin-bottom: 0; font-size: 15px; line-height: 1.7;">
              Enjoy your session and thank you for using our platform.
              ${supportEmail ? ` If you need any help, contact us at <a href="mailto:${supportEmail}">${supportEmail}</a>.` : ""}
            </p>
          </div>
        </div>
      </div>
    `,
  };
}

async function sendLoginCongratulationsEmail(account) {
  if (!account?.email) {
    console.log(
      `[login-mail] Skipped congratulations email because no email address was found for user ${account?._id || "unknown"}.`,
    );
    return;
  }

  const mailPayload = buildLoginCongratulationsEmail(account);

  console.log(
    `[login-mail] Attempting congratulations email for ${account.email} (${account._id}).`,
  );

  await sendMail({
    to: account.email,
    subject: mailPayload.subject,
    text: mailPayload.text,
    html: mailPayload.html,
  });

  console.log(
    `[login-mail] Congratulations email sent successfully to ${account.email} (${account._id}).`,
  );
}

async function issueTokensAndPersist(account, accountType) {
  const payload = buildAuthPayload(account, accountType);
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);

  account.refreshToken = refreshToken;
  account.lastLogin = new Date();
  await account.save();

  return { accessToken, refreshToken, user: sanitizeAccount(account, accountType) };
}

async function handleLogin(req, res, options) {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!ensureDatabaseConnection(res)) {
    return;
  }

  if (!email || !password) {
    return res.status(400).json({
      flag: "0",
      message: "Email and password are required.",
    });
  }

  try {
    const account = await options.model.findOne({ email });

    if (!account) {
      return res.json({ flag: "0", message: "Invalid email or password." });
    }

    if (options.accountType === "user" && account.status !== "active") {
      return res
        .status(403)
        .json({ flag: "0", message: "Your account is not active." });
    }

    const passwordMatch = await bcrypt.compare(password, account.password);

    if (!passwordMatch) {
      return res.json({ flag: "0", message: "Invalid email or password." });
    }

    const { accessToken, refreshToken, user } = await issueTokensAndPersist(
      account,
      options.accountType
    );

    if (options.accountType === "user") {
      sendLoginCongratulationsEmail(account).catch((mailError) => {
        console.error(
          `[login-mail] Failed to send congratulations email to ${account.email} (${account._id}): ${mailError.message}`,
        );
      });
    }

    setAccessTokenCookie(res, accessToken);
    setRefreshTokenCookie(res, refreshToken);

    return res.json({
      flag: "1",
      name: account.name,
      id: account._id,
      role: user.role,
      accessToken,
      user,
    });
  } catch (error) {
    console.error(`${options.accountType} login error:`, error);
    return res.status(500).json({ flag: "0", message: "Database error" });
  }
}

router.post("/login", async (req, res) => {
  return handleLogin(req, res, { model: Users, accountType: "user" });
});

router.post("/api/admin/login", async (req, res) => {
  return handleLogin(req, res, { model: Admin, accountType: "admin" });
});

router.post("/auth/refresh", async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (!refreshToken) {
    return res
      .status(401)
      .json({ flag: "0", message: "Refresh token is required." });
  }

  if (!ensureDatabaseConnection(res)) {
    return;
  }

  try {
    const decoded = verifyRefreshToken(refreshToken);
    const Model = getModelByAccountType(decoded.accountType);
    const account = await Model.findById(decoded.id);

    if (!account || account.refreshToken !== refreshToken) {
      return res
        .status(401)
        .json({ flag: "0", message: "Invalid refresh token." });
    }

    if (decoded.accountType === "user" && account.status !== "active") {
      account.refreshToken = null;
      await account.save();
      clearRefreshTokenCookie(res);
      return res
        .status(403)
        .json({ flag: "0", message: "Your account is not active." });
    }

    const { accessToken, refreshToken: rotatedToken, user } =
      await issueTokensAndPersist(account, decoded.accountType);

    setAccessTokenCookie(res, accessToken);
    setRefreshTokenCookie(res, rotatedToken);

    return res.json({
      flag: "1",
      accessToken,
      user,
    });
  } catch (error) {
    clearAccessTokenCookie(res);
    clearRefreshTokenCookie(res);
    return res
      .status(401)
      .json({ flag: "0", message: "Invalid or expired refresh token." });
  }
});

router.post("/auth/logout", async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (!ensureDatabaseConnection(res)) {
    clearAccessTokenCookie(res);
    clearRefreshTokenCookie(res);
    return res.status(503).json({
      flag: "0",
      message: "Database is unavailable. Please try again later.",
    });
  }

  try {
    if (refreshToken) {
      try {
        const decoded = verifyRefreshToken(refreshToken);
        const Model = getModelByAccountType(decoded.accountType);
        await Model.findByIdAndUpdate(decoded.id, { refreshToken: null });
      } catch (error) {
        await Promise.all([
          Users.updateOne({ refreshToken }, { refreshToken: null }),
          Admin.updateOne({ refreshToken }, { refreshToken: null }),
        ]);
      }
    }

    clearRefreshTokenCookie(res);
    clearAccessTokenCookie(res);
    return res.json({ flag: "1", message: "Logged out successfully." });
  } catch (error) {
    console.error("Logout error:", error);
    clearRefreshTokenCookie(res);
    clearAccessTokenCookie(res);
    return res.status(500).json({ flag: "0", message: "Database error" });
  }
});

router.get("/auth/me", authenticateAccessToken, async (req, res) => {
  if (!ensureDatabaseConnection(res)) {
    return;
  }

  try {
    const Model = getModelByAccountType(req.auth.accountType);
    const account = await Model.findById(req.auth.id);

    if (!account) {
      return res.status(404).json({ flag: "0", message: "User not found." });
    }

    if (req.auth.accountType === "user" && account.status !== "active") {
      return res
        .status(403)
        .json({ flag: "0", message: "Your account is not active." });
    }

    return res.json({
      flag: "1",
      user: sanitizeAccount(account, req.auth.accountType),
    });
  } catch (error) {
    console.error("Fetch current user error:", error);
    return res.status(500).json({ flag: "0", message: "Database error" });
  }
});

module.exports = router;
