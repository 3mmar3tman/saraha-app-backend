const generateOTP = require("../utils/generateOTP");
const sendEmail = require("../utils/sendEmail");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const User = require("../models/user.model");
const AppError = require("../utils/AppError");
const escapeRegex = require("../utils/escapeRegex");
const googleClient = require("../config/google.config");
const jwt = require("jsonwebtoken");
const cloudinary = require("../config/cloudinary");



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
  let uploadedPublicId = null;
  let profileUpdated = false;

  try {
    if (!req.file || !req.file.buffer) {
      throw new AppError("Profile picture is required", 400);
    }

    // 1. Verify actual image content using Magic Bytes
    const { fileTypeFromBuffer } = await import("file-type");

    const detectedType = await fileTypeFromBuffer(req.file.buffer);

    const allowedTypes = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    };

    const extension = require("path")
      .extname(req.file.originalname)
      .toLowerCase();

    const expectedMimeType = allowedTypes[extension];

    if (
      !detectedType ||
      !expectedMimeType ||
      detectedType.mime !== expectedMimeType ||
      req.file.mimetype !== detectedType.mime
    ) {
      throw new AppError(
        "Invalid image content. Only genuine JPG, PNG, and WEBP images are allowed",
        400
      );
    }

    // 2. Get existing user and old Cloudinary image ID
    const existingUser = await User.findById(req.user._id)
      .select("profilePicture profilePicturePublicId");

    if (!existingUser) {
      throw new AppError("User not found", 404);
    }

    const oldPublicId = existingUser.profilePicturePublicId;

    // 3. Upload image to Cloudinary
    const base64Image = `data:${detectedType.mime};base64,${req.file.buffer.toString("base64")}`;

    const uploadResult = await cloudinary.uploader.upload(
      base64Image,
      {
        folder: "saraha/profile",
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
      }
    );

    uploadedPublicId = uploadResult.public_id;

    // 4. Update user in database
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        profilePicture: uploadResult.secure_url,
        profilePicturePublicId: uploadResult.public_id,
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("-password -otp -otpExpires");

    if (!updatedUser) {
      throw new AppError("User not found", 404);
    }

    profileUpdated = true;

    // 5. Delete old Cloudinary image after successful DB update
    if (oldPublicId && oldPublicId !== uploadedPublicId) {
      try {
        await cloudinary.uploader.destroy(oldPublicId, {
          resource_type: "image",
        });
      } catch (cleanupError) {
        console.error("Old profile image cleanup failed");
      }
    }

    // 6. Send response
    return res.status(200).json({
      success: true,
      message: "Profile picture uploaded successfully",
      user: updatedUser,
    });

  } catch (error) {
    // Delete newly uploaded image if database update failed
    if (!profileUpdated && uploadedPublicId) {
      try {
        await cloudinary.uploader.destroy(uploadedPublicId, {
          resource_type: "image",
        });
      } catch (cleanupError) {
        console.error("New profile image cleanup failed");
      }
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
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // 5. Update the password, consume the reset token, and bump the token
    //    version atomically. The filter re-checks the reset token so a
    //    concurrent request cannot replay it.
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        passwordResetToken: hashedResetToken,
        passwordResetTokenExpires: { $gt: new Date() },
      },
      {
        $set: {
          password: hashedPassword,
          passwordResetToken: null,
          passwordResetTokenExpires: null,
        },
        $inc: { tokenVersion: 1 },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedUser) {
      throw new AppError("Invalid or expired reset token", 400);
    }

    // 6. Response. No token is returned: every existing session is invalid
    //    and the user must log in again.
    res.status(200).json({
      success: true,
      message: "Password reset successfully. Please login again.",
    });

  } catch (error) {
    next(error);
  }
};

const searchUsers = async (req, res, next) => {
  try {
    const name = req.validatedQuery?.name;

    if (typeof name !== "string" || !name.trim()) {
      throw new AppError("Search name is required", 400);
    }

    const searchTerm = escapeRegex(name.trim());

    const users = await User.find({
      name: { $regex: searchTerm, $options: "i" },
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
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // 5. Update the password and bump the token version atomically.
    //    All previously issued tokens keep the old version and become invalid.
    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      {
        $set: { password: hashedPassword },
        $inc: { tokenVersion: 1 },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedUser) {
      throw new AppError("User not found", 404);
    }

    // 6. Issue a fresh token for the current device using the new version.
    //    Other devices still hold the old version and will be rejected.
    const token = jwt.sign(
      {
        id: updatedUser._id,
        tokenVersion: updatedUser.tokenVersion || 0,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "7d",
      }
    );

    // 7. Send response
    return res.status(200).json({
      success: true,
      message: "Password changed successfully. Other devices have been logged out.",
      token,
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

