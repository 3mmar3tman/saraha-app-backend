
const { z } = require("zod");

// Reusable email validation
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email")
  .max(254, "Email is too long");

// Reusable password validation
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must not exceed 128 characters")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[0-9]/, "Password must contain at least one number");

// Register validation
const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Name must be at least 3 characters")
      .max(30, "Name must not exceed 30 characters"),

    email: emailSchema,

    password: passwordSchema,
  })
  .strict();

// Update profile validation
const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Name must be at least 3 characters")
      .max(30, "Name must not exceed 30 characters")
      .optional(),

    age: z
      .number()
      .int("Age must be an integer")
      .min(13, "You must be at least 13 years old")
      .max(120, "Please enter a valid age")
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Please provide at least one field to update"
  );

// Login validation
const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, "Password is required"),
  })
  .strict();

// Email verification validation
const verifyEmailSchema = z
  .object({
    email: emailSchema,
    otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
  })
  .strict();

// Forgot password validation
const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

// Verify reset OTP validation
const verifyResetOTPSchema = z
  .object({
    email: emailSchema,
    otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
  })
  .strict();

// Reset password validation
const resetPasswordSchema = z
  .object({
    newPassword: passwordSchema,
  })
  .strict();

  // Change password validation
const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current password is required"),

    newPassword: passwordSchema,

    confirmPassword: z
      .string()
      .min(1, "Please confirm your new password"),
  })
  .strict()
  .refine(
    (data) => data.newPassword === data.confirmPassword,
    {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    }
  )
  .refine(
    (data) => data.currentPassword !== data.newPassword,
    {
      message: "New password must be different from current password",
      path: ["newPassword"],
    }
  );

const googleLoginSchema = z
  .object({
    idToken: z.string().min(1, "Google ID token is required"),
  })
  .strict();

// User search validation
const searchUsersSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Search name is required")
    .max(50, "Search name must not exceed 50 characters"),
});

module.exports = {
  registerSchema,
  updateProfileSchema,
  loginSchema,
  googleLoginSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  verifyResetOTPSchema,
  resetPasswordSchema,
  changePasswordSchema,
  searchUsersSchema,
};
