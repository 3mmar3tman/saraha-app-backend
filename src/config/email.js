
const nodemailer = require("nodemailer");

const emailUser = process.env.EMAIL_USER;
const emailPass = process.env.EMAIL_PASS;

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: emailUser,
    pass: emailPass,
  },
});

const sendEmail = async ({ to, subject, text }) => {
  if (!emailUser || !emailPass) {
    const error = new Error("Email service is not configured");
    error.statusCode = 500;
    throw error;
  }

  try {
    await transporter.sendMail({
      from: emailUser,
      to,
      subject,
      text,
    });
  } catch (originalError) {
    // Log only a safe error code, never the raw SMTP error.
    console.error("Email delivery failed:", {
      code: originalError.code || "UNKNOWN",
    });

    const error = new Error("Unable to send email");
    error.statusCode = 500;
    throw error;
  }
};

module.exports = sendEmail;
