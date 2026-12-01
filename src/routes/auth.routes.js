const express = require("express");
const router = express.Router();

const { 
  register,
  verifyEmail,
  login,
  googleLogin,
  uploadProfilePicture,
  updateProfile ,
  forgotPassword,
  verifyResetOTP,
  resetPassword,  

} = require("../controllers/auth.controller");
const validate = require("../middlewares/validation.middleware");
const { registerSchema,updateProfileSchema } = require("../validators/auth.validation");
const upload = require("../middlewares/upload.middleware");
const authMiddleware = require("../middlewares/auth.middleware");


router.post(
  "/profile-picture",
  authMiddleware,
  upload.single("profilePicture"),
  uploadProfilePicture
);

router.post(
  "/register",
  validate(registerSchema),
  register
);
router.post("/verify-email", verifyEmail);

router.patch(
  "/profile",
  authMiddleware,
  validate(updateProfileSchema),
  updateProfile
);
router.post("/login", login);

router.post("/googleLogin", googleLogin);

// Forgot Password
router.post("/forgot-password", forgotPassword);

// Verify OTP
router.post("/verify-reset-otp", verifyResetOTP);

// Reset Password
router.patch("/reset-password", resetPassword);



module.exports = router;