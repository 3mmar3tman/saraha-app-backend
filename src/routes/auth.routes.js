
const express = require("express");
const router = express.Router();

const {
  register,
  verifyEmail,
  login,
  googleLogin,
  uploadProfilePicture,
  updateProfile,
  forgotPassword,
  verifyResetOTP,
  resetPassword,
  getMe,
  searchUsers,
  changePassword,
  logoutAllDevices,
} = require("../controllers/auth.controller");

const {
  loginLimiter,
  registerLimiter,
  otpLimiter,
  forgotPasswordLimiter,
  uploadLimiter,
} = require("../middlewares/rateLimit.middleware");

const validate = require("../middlewares/validation.middleware");
const validateQuery = validate.validateQuery;

const {
  registerSchema,
  verifyEmailSchema,
  loginSchema,
  googleLoginSchema,
  updateProfileSchema,
  forgotPasswordSchema,
  verifyResetOTPSchema,
  resetPasswordSchema,
  changePasswordSchema,
  searchUsersSchema,
} = require("../validators/auth.validation");

const upload = require("../middlewares/upload.middleware");
const authMiddleware = require("../middlewares/auth.middleware");

// Register
router.post(
  "/register",
  registerLimiter,
  validate(registerSchema),
  register
);

// Verify email
router.post(
  "/verify-email",
  otpLimiter,
  validate(verifyEmailSchema),
  verifyEmail
);

// Login
router.post(
  "/login",
  loginLimiter,
  validate(loginSchema),
  login
);

// Google Login
router.post(
  "/googleLogin",
  loginLimiter,
  validate(googleLoginSchema),
  googleLogin
);

// Profile picture
router.post(
  "/profile-picture",
  uploadLimiter,
  authMiddleware,
  upload.single("profilePicture"),
  uploadProfilePicture
);

// Update profile
router.patch(
  "/profile",
  authMiddleware,
  validate(updateProfileSchema),
  updateProfile
);

// Forgot password
router.post(
  "/forgot-password",
  forgotPasswordLimiter,
  validate(forgotPasswordSchema),
  forgotPassword
);

// Verify reset OTP
router.post(
  "/verify-reset-otp",
  otpLimiter,
  validate(verifyResetOTPSchema),
  verifyResetOTP
);

// Reset password
router.patch(
  "/reset-password",
  otpLimiter,
  validate(resetPasswordSchema),
  resetPassword
);

// Get current user
router.get("/me", authMiddleware, getMe);

// Search users
router.get(
  "/search",
  authMiddleware,
  validateQuery(searchUsersSchema),
  searchUsers
);

// Change password
router.patch(
  "/change-password",
  authMiddleware,
  validate(changePasswordSchema),
  changePassword
);

// Logout all devices
router.post("/logout-all-devices", authMiddleware, logoutAllDevices);

module.exports = router;
