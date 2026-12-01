
const multer = require("multer");

const errorHandler = (err, req, res, next) => {
  console.error(err);

  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || "Internal Server Error";

  // Mongoose invalid ObjectId
  if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource ID";
  }

  // Mongoose validation errors
  if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Validation failed";
  }

  // Duplicate MongoDB fields
  if (err.code === 11000) {
    statusCode = 409;
    message = "This resource already exists";
  }

  // Multer errors
  if (err instanceof multer.MulterError) {
    statusCode = 400;

    if (err.code === "LIMIT_FILE_SIZE") {
      message = "File size cannot exceed 5 MB";
    } else if (err.code === "LIMIT_FILE_COUNT") {
      message = "Only one file is allowed";
    } else {
      message = "File upload failed";
    }
  }

  // Unsupported image type
  if (
    err.message ===
    "Only JPG, PNG, and WEBP images are allowed"
  ) {
    statusCode = 400;
    message = err.message;
  }

  // Invalid JSON
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    statusCode = 400;
    message = "Invalid JSON request body";
  }

  // Never expose internal server errors
  if (statusCode >= 500) {
    message = "Internal Server Error";
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === "development" && statusCode >= 500
      ? { error: err.message }
      : {}),
  });
};

module.exports = errorHandler;
