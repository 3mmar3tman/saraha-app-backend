
require("dotenv").config();

const express = require("express");
const connectDB = require("./config/db");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { connectRedis } = require("./config/redis");
const errorHandler = require("./middlewares/error.middleware");
const authRoutes = require("./routes/auth.routes");
const messageRoutes = require("./routes/messageRoutes");

const app = express();


const limiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minutes
  limit: 10, // 3 requests per IP
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests, please try again later.",
  },
});

app.use(helmet());
app.use(limiter);
app.use(express.json());


app.use("/auth",authRoutes);
app.use("/messages", messageRoutes);

app.use(errorHandler);

const startServer = async () => {
  await connectDB();
  await connectRedis();

  app.listen(process.env.PORT || 3000, () => {
    console.log("Server is running");
  });
};

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
