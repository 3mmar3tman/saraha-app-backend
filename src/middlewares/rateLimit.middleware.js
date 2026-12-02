
const rateLimit = require("express-rate-limit");

const createLimiter = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message,
    },
  });

// General API protection
const globalLimiter = createLimiter(
  60 * 1000,
  100,
  "Too many requests. Please try again later."
);

// Authentication attempts
const loginLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "Too many login attempts. Try again later."
);

// Registration
const registerLimiter = createLimiter(
  60 * 60 * 1000,
  5,
  "Too many registration attempts. Try again later."
);

// OTP and password recovery
const otpLimiter = createLimiter(
  15 * 60 * 1000,
  5,
  "Too many OTP attempts. Try again later."
);

const forgotPasswordLimiter = createLimiter(
  60 * 60 * 1000,
  5,
  "Too many password reset requests. Try again later."
);

// File uploads
const uploadLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "Too many upload attempts. Try again later."
);

module.exports = {
  globalLimiter,
  loginLimiter,
  registerLimiter,
  otpLimiter,
  forgotPasswordLimiter,
  uploadLimiter,
};
