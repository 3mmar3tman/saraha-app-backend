
require("dotenv").config();

const express = require("express");
const connectDB = require("./config/db");
const helmet = require("helmet");
const { connectRedis } = require("./config/redis");
const errorHandler = require("./middlewares/error.middleware");
const authRoutes = require("./routes/auth.routes");
const messageRoutes = require("./routes/messageRoutes");
const { globalLimiter } = require("./middlewares/rateLimit.middleware");

const app = express();
const path = require("path");

app.use(
  "/uploads",
  express.static(path.join(process.cwd(), "uploads"))
);

// Trust proxy only when your deployment actually uses one.
// Configure the exact proxy count/address for your hosting provider.
// app.set("trust proxy", 1);

// Security headers
app.use(helmet());

// CORS configuration
const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PATCH, PUT, DELETE, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, x-reset-token"
    );
  }

  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.includes(origin)) {
      return res.status(403).end();
    }

    return res.status(204).end();
  }

  next();
});

// Request body limits
app.use(express.json({ limit: "10kb" }));

// Global rate limit
app.use(globalLimiter);

// Routes
app.use("/auth", authRoutes);
app.use("/messages", messageRoutes);

// Global error handler (must be last)
app.use(errorHandler);

const startServer = async () => {
  await connectDB();
  await connectRedis();

  app.listen(process.env.PORT || 3000, () => {
    console.log("Server is running");
  });
};

startServer().catch((error) => {
  console.error("Failed to start server:", error.message);
  process.exit(1);
});
