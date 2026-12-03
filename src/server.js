require("dotenv").config();

const express = require("express");
const path = require("path");
const os = require("os");
const helmet = require("helmet");

const connectDB = require("./config/db");
const { connectRedis } = require("./config/redis");
const errorHandler = require("./middlewares/error.middleware");
const authRoutes = require("./routes/auth.routes");
const messageRoutes = require("./routes/messageRoutes");
const { globalLimiter } = require("./middlewares/rateLimit.middleware");

const app = express();

// Vercel شغال ورا proxy، ومهم للـ rate limit
if (process.env.VERCEL) {
  app.set("trust proxy", 1);
}

// Security headers
app.use(helmet());

// CORS configuration

const allowedOrigins = [
  "http://localhost:5173",
  "https://saraha-app-frontend-phi.vercel.app",
  ...(process.env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
];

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


// نفس مكان الرفع اللي في ملف multer
const baseDir = process.env.VERCEL ? os.tmpdir() : process.cwd();
app.use("/uploads", express.static(path.join(baseDir, "uploads")));

// الاتصال بالداتابيز و Redis مرة واحدة
let ready;
const connectServices = () => {
  if (!ready) {
    ready = (async () => {
      await connectDB();
      await connectRedis();
    })().catch((error) => {
      ready = undefined;
      throw error;
    });
  }
  return ready;
};

app.use(async (req, res, next) => {
  try {
    await connectServices();
    next();
  } catch (error) {
    console.error("Connection failed:", error.message);
    next(error);
  }
});

// Request body limits
app.use(express.json({ limit: "10kb" }));

// Global rate limit
app.use(globalLimiter);

// للتأكد إن السيرفر شغال
app.get("/", (req, res) => {
  res.json({ message: "Saraha API is running" });
});

// Routes
app.use("/auth", authRoutes);
app.use("/messages", messageRoutes);

// Global error handler (must be last)
app.use(errorHandler);

// على جهازك بس
if (!process.env.VERCEL) {
  connectServices()
    .then(() => {
      app.listen(process.env.PORT || 3000, () => {
        console.log("Server is running");
      });
    })
    .catch((error) => {
      console.error("Failed to start server:", error.message);
      process.exit(1);
    });
}

module.exports = app;