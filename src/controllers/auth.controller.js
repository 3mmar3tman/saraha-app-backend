const generateOTP = require("../utils/generateOTP");
const sendEmail = require("../utils/sendEmail");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const User = require("../models/user.model");
const AppError = require("../utils/AppError");
const googleClient = require("../config/google.config");
const jwt = require("jsonwebtoken");
const fs = require("fs");
const path = require("path");



const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    // 1. Validate data
    if (!name || !email || !password) {
      return next(
        new AppError("All fields are required", 400)
      );
    }

    // 2. Check existing user
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return next(
        new AppError("Email already exists", 409)
      );
    }

    // 3. Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 4. Generate OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    // 5. Set OTP expiration (10 minutes)
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

    // 6. Create user
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      otp,
      otpExpires,
      isVerified: false,
    });

    await sendEmail({
        to: user.email,
        subject: "Saraha - Verify Your Email",
        text: `Your email verification code is: ${otp}. This code expires in 10 minutes.`,
     });

    // 7. Send response
    return res.status(201).json({
      success: true,
      message: "Registration successful. Verify your email.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
      },
    });

  } catch (error) {
    return next(error);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      throw new AppError("Email and OTP are required", 400);
    }

    const user = await User.findOne({
      email: email.toLowerCase(),
      otp,
      otpExpires: { $gt: new Date() },
    }).select("+otp +otpExpires");

    if (!user) {
      throw new AppError("Invalid or expired OTP", 400);
    }

    user.isVerified = true;
    user.otp = undefined;
    user.otpExpires = undefined;

    await user.save();

    res.status(200).json({
      success: true,
      message: "Email verified successfully",
    });
  } catch (error) {
    next(error);
  }
};


const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // 1. Validate data
    if (!email || !password) {
      return next(
        new AppError("Email and password are required", 400)
      );
    }

    // 2. Find user
    const user = await User.findOne({ email }).select("+password +isVerified");

    if (!user) {
      return next(
        new AppError("Invalid email or password", 401)
      );
    }


    // 3. Compare password
    const isPasswordMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordMatch) {
      return next(
        new AppError("Invalid email or password", 401)
      );
    }

    // 4. Check email verification
    if (!user.isVerified) {
      return next(
        new AppError("Please verify your email first", 403)
      );
    }
  const token = jwt.sign(
    { 
      id: user._id,
      tokenVersion: user.tokenVersion || 0,
    },
       process.env.JWT_SECRET,
    {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    }
  );
   
    // 5. Success response
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
      },
    });

  } catch (error) {
    return next(error);
  }
};

const googleLogin = async (req, res, next) => {
  try {
    // 1. Get Google ID Token from request
    const { idToken } = req.body;

    if (!idToken) {
      return next(
        new AppError("Google ID Token is required", 400)
      );
    }

    // 2. Verify Google ID Token
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    const {
      sub: googleId,
      name,
      email,
      email_verified,
    } = payload;

    // 3. Check Google email verification
    if (!email || !email_verified) {
      return next(
        new AppError("Google email is not verified", 401)
      );
    }

    // 4. Check if Google account already exists
    let user = await User.findOne({ googleId });

    // 5. If user doesn't exist, search by email
    if (!user) {
      user = await User.findOne({
        email: email.toLowerCase(),
      });

      if (user) {
        // Link the verified Google account
        if (user.googleId && user.googleId !== googleId) {
          return next(
            new AppError("This email is linked to another Google account", 409)
          );
        }

        user.googleId = googleId;
        user.isVerified = true;
        user.otp = undefined;
        user.otpExpires = undefined;

        await user.save();
      } else {
        // 6. Create a new Google user
        user = await User.create({
          name,
          email: email.toLowerCase(),
          googleId,
          isVerified: true,
        });
      }
    }

    // 7. Generate JWT
    const token = jwt.sign(
      {
         id: user._id,
         tokenVersion: user.tokenVersion || 0,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "7d",
      }
    );

    // 8. Send response
    return res.status(200).json({
      success: true,
      message: "Google login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
      },
    });

  } catch (error) {
    return next(error);
  }
};


const uploadProfilePicture = async (req, res, next) => {
  let profileUpdated = false;
  let uploadedFilePath = null;

  const uploadDir = path.resolve(
    process.cwd(),
    "uploads",
    "profile"
  );

  // Ensure a file path is inside uploads/profile
  const isInsideUploadDir = (filePath) => {
    if (!filePath) return false;

    const resolvedPath = path.resolve(filePath);
    const relativePath = path.relative(uploadDir, resolvedPath);

    return (
      relativePath !== "" &&
      !relativePath.startsWith("..") &&
      !path.isAbsolute(relativePath)
    );
  };

  // Safely delete a file inside uploads/profile only
  const safeDeleteFile = async (filePath) => {
    try {
      if (isInsideUploadDir(filePath)) {
        await fs.promises.unlink(filePath);
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.error("Profile image cleanup failed");
      }
    }
  };

  try {
    console.log("Uploaded file:", req.file);
console.log("Request body:", req.body);
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Profile picture is required",
      });
    }

    uploadedFilePath = path.resolve(req.file.path);

    if (!isInsideUploadDir(uploadedFilePath)) {
      const error = new Error("Invalid upload location");
      error.statusCode = 400;
      throw error;
    }

    // 1. Verify actual file content using Magic Bytes
    const { fileTypeFromFile } = await import("file-type");

    const detectedType = await fileTypeFromFile(uploadedFilePath);

    const allowedTypes = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    };

    const extension = path
      .extname(req.file.originalname)
      .toLowerCase();

    const expectedMimeType = allowedTypes[extension];

    if (
      !detectedType ||
      !expectedMimeType ||
      detectedType.mime !== expectedMimeType ||
      req.file.mimetype !== detectedType.mime
    ) {
      const error = new Error(
        "Invalid image content. Only genuine JPG, PNG, and WEBP images are allowed"
      );

      error.statusCode = 400;
      throw error;
    }

    // 2. Get current user and old image path
    const existingUser = await User.findById(req.user._id)
      .select("profilePicture");

    if (!existingUser) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }

    const oldImagePath = existingUser.profilePicture;

    // 3. Update user with the new image
    const imagePath = `/uploads/profile/${req.file.filename}`;

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        profilePicture: imagePath,
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("-password -otp -otpExpires");

    if (!updatedUser) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }

    profileUpdated = true;

    // 4. Delete old image only after successful DB update
    if (
      oldImagePath &&
      oldImagePath.startsWith("/uploads/profile/")
    ) {
      const oldFilename = oldImagePath.slice(
        "/uploads/profile/".length
      );

      // Accept only a filename, not a path containing directories
      if (
        oldFilename &&
        path.basename(oldFilename) === oldFilename
      ) {
        const oldFilePath = path.resolve(
          uploadDir,
          oldFilename
        );

        if (oldFilePath !== uploadedFilePath) {
          await safeDeleteFile(oldFilePath);
        }
      }
    }

    // 5. Return response
    return res.status(200).json({
      success: true,
      message: "Profile picture uploaded successfully",
      user: updatedUser,
    });
  } catch (error) {
    // Remove the new file if the update did not succeed
    if (!profileUpdated && uploadedFilePath) {
      await safeDeleteFile(uploadedFilePath);
    }

    next(error);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const { name, age } = req.body;

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      {
        ...(name !== undefined && { name }),
        ...(age !== undefined && { age }),
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("-password -otp -otpExpires");

    if (!updatedUser) {
      throw new AppError("User not found", 404);
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};

const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .select("-password -otp -otpExpires -passwordResetOTP -passwordResetToken");

    if (!user) {
      throw new AppError("User not found", 404);
    }

    return res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};


const forgotPassword = async (req, res, next) => {
  try {
    // 1. Get email from request
    const { email } = req.body;

    // 2. Find user
    const user = await User.findOne({ email });

    // 3. Generate a generic response
    const response = {
      success: true,
      message: "If the account exists, a reset code will be sent.",
    };

    // Don't reveal whether an email is registered
    if (!user) {
      return res.status(200).json(response);
    }

    // 4. Generate OTP
    const otp = generateOTP();

    // 5. Hash OTP before saving
    const hashedOTP = crypto
      .createHash("sha256")
      .update(otp)
      .digest("hex");

    // 6. Save OTP and expiration
    user.passwordResetOTP = hashedOTP;

    user.passwordResetOTPExpires = new Date(
      Date.now() + 10 * 60 * 1000
    );

    // Invalidate previous reset attempts
    user.passwordResetToken = null;
    user.passwordResetTokenExpires = null;

    await user.save();

    // 7. Send OTP to email
    await sendEmail({
      to: user.email,
      subject: "Saraha - Password Reset",
      text: `Your password reset code is: ${otp}. It expires in 10 minutes.`,
    });

    // 8. Send response
    return res.status(200).json(response);

  } catch (error) {
    next(error);
  }
};

const verifyResetOTP = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      throw new AppError("Email and OTP are required", 400);
    }

    const hashedOTP = crypto
      .createHash("sha256")
      .update(otp)
      .digest("hex");

    const user = await User.findOne({
      email,
      passwordResetOTP: hashedOTP,
      passwordResetOTPExpires: {
        $gt: new Date(),
      },
    }).select("+passwordResetOTP +passwordResetOTPExpires");

    if (!user) {
      throw new AppError("Invalid or expired OTP", 400);
    }

    const resetToken = crypto.randomBytes(32).toString("hex");

    const hashedResetToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    user.passwordResetToken = hashedResetToken;

    user.passwordResetTokenExpires = new Date(
      Date.now() + 10 * 60 * 1000
    );

    user.passwordResetOTP = null;
    user.passwordResetOTPExpires = null;

    await user.save();

    res.status(200).json({
      success: true,
      message: "OTP verified successfully",
      resetToken,
    });

  } catch (error) {
    next(error);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { newPassword } = req.body;
    const resetToken = req.headers["x-reset-token"];

    // 1. Validate input
    if (!resetToken || !newPassword) {
      throw new AppError(
        "Reset token and new password are required",
        400
      );
    }

    if (newPassword.length < 8) {
      throw new AppError(
        "Password must be at least 8 characters",
        400
      );
    }

    // 2. Hash reset token
    const hashedResetToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    // 3. Find user
    const user = await User.findOne({
      passwordResetToken: hashedResetToken,
      passwordResetTokenExpires: {
        $gt: new Date(),
      },
    }).select("+passwordResetToken +passwordResetTokenExpires");

    if (!user) {
      throw new AppError(
        "Invalid or expired reset token",
        400
      );
    }

    // 4. Hash new password
    user.password = await bcrypt.hash(newPassword, 12);

    // 5. Clear reset token
    user.passwordResetToken = null;
    user.passwordResetTokenExpires = null;

    // 6. Save changes
    await user.save();

    // 7. Response
    res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });

  } catch (error) {
    next(error);
  }
};

const searchUsers = async (req, res, next) => {
  try {
    const { name } = req.query;

    if (!name || !name.trim()) {
      throw new AppError("Search name is required", 400);
    }
 
const users = await User.find({
  name: { $regex: name.trim(), $options: "i" },
  _id: { $ne: req.user.id },
  isVerified: true,
})
  .select("name profilePicture")
  .limit(10);


    res.status(200).json({
      success: true,
      results: users.length,
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // 1. Find current user and explicitly include password
    const user = await User.findById(req.user.id).select("+password");

    if (!user) {
      throw new AppError("User not found", 404);
    }

    // 2. Check if user has a password
    // Google-only accounts don't have a password
    if (!user.password) {
      throw new AppError(
        "Your account does not have a password. Please use password reset first.",
        400
      );
    }

    // 3. Compare current password
    const isPasswordMatch = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isPasswordMatch) {
      throw new AppError("Current password is incorrect", 400);
    }

    // 4. Hash new password
    user.password = await bcrypt.hash(newPassword, 12);

    // 5. Save updated password
    await user.save();

    // 6. Send response
    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    next(error);
  }
};

const logoutAllDevices = async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $inc: { tokenVersion: 1 } },
      { new: true }
    );

    if (!user) {
      throw new AppError("User not found", 404);
    }

    return res.status(200).json({
      success: true,
      message: "Logged out from all devices successfully",
    });
  } catch (error) {
    next(error);
  }
};
module.exports = {
  register,
  verifyEmail,
  login,
  googleLogin,
  changePassword,
  verifyResetOTP,
  forgotPassword,
  resetPassword,
  uploadProfilePicture,
  updateProfile,
  getMe,
  searchUsers,
  logoutAllDevices,

};

