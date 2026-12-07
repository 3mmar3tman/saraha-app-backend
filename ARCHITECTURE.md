# Saraha Backend – Architecture Documentation

## 1. Overview

The Saraha backend is a RESTful API built with Node.js and Express.js. It provides authentication, user profile management, and anonymous messaging functionality.

The application follows a modular architecture that separates routing, business logic, database models, middleware, configuration, and validation.

## 2. Project Structure

saraha-backend/
├── src/
│   ├── config/
│   │   ├── cloudinary.js
│   │   ├── db.js
│   │   ├── email.js
│   │   ├── google.config.js
│   │   └── redis.js
│   │
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   └── message.controller.js
│   │
│   ├── middlewares/
│   │   ├── auth.middleware.js
│   │   ├── error.middleware.js
│   │   ├── rateLimit.middleware.js
│   │   ├── upload.middleware.js
│   │   └── validation.middleware.js
│   │
│   ├── models/
│   │   ├── message.model.js
│   │   └── user.model.js
│   │
│   ├── routes/
│   │   ├── auth.routes.js
│   │   └── messageRoutes.js
│   │
│   ├── utils/
│   │   ├── AppError.js
│   │   ├── generateOTP.js
│   │   └── sendEmail.js
│   │
│   ├── validators/
│   │   └── auth.validation.js
│   │
│   └── server.js
│
├── package.json
└── README.md


## 3. Main Architectural Layers

### 3.1 Server Entry Point

**File:** `src/server.js`

The server entry point is responsible for configuring and initializing the Express application.

Its responsibilities include:

- Loading environment variables.
- Creating the Express application.
- Configuring security headers using Helmet.
- Configuring CORS and allowed frontend origins.
- Serving uploaded files through the `/uploads` static route.
- Initializing MongoDB and Redis connections.
- Configuring JSON request body limits.
- Applying global rate limiting.
- Registering API routes.
- Registering the centralized error handler.
- Starting the HTTP server in local development.

The application also supports deployment on Vercel, where the Express application is exported instead of starting a standalone HTTP server.

### 3.2 Configuration Layer

**Directory:** `src/config/`

This layer contains external service configurations and connection logic.

| File | Responsibility |
|---|---|
| `db.js` | MongoDB database connection |
| `redis.js` | Redis connection |
| `cloudinary.js` | Cloudinary configuration |
| `email.js` | Email transport configuration |
| `google.config.js` | Google authentication configuration |

Keeping service configurations separate makes the application easier to maintain and configure.

### 3.3 Routes Layer

**Directory:** `src/routes/`

Routes define the API endpoints and connect incoming HTTP requests to their corresponding middleware and controller functions.

The application has two main route groups:

- `/auth` – Authentication and user account operations.
- `/messages` – Anonymous messaging operations.

Routes are responsible for defining HTTP methods, endpoint paths, and the middleware execution order.

### 3.4 Controllers Layer

**Directory:** `src/controllers/`

Controllers contain the main request-handling logic.

| File | Responsibility |
|---|---|
| `auth.controller.js` | Registration, login, email verification, profile management, password operations, and user search |
| `message.controller.js` | Sending, retrieving, reading, deleting, and tracking messages |

Controllers process requests, interact with models and external services, and return appropriate HTTP responses.

### 3.5 Models Layer

**Directory:** `src/models/`

This layer defines the MongoDB data structures using Mongoose.

| Model | Responsibility |
|---|---|
| `user.model.js` | User account and profile data |
| `message.model.js` | Anonymous message data and relationships between senders and recipients |

Models provide the data layer used by controllers to interact with MongoDB.

### 3.6 Middleware Layer

**Directory:** `src/middlewares/`

Middleware functions handle reusable request-processing operations.

| Middleware | Responsibility |
|---|---|
| `auth.middleware.js` | Authentication and protected-route access |
| `error.middleware.js` | Centralized error handling |
| `rateLimit.middleware.js` | Global and endpoint-specific rate limiting |
| `upload.middleware.js` | Profile picture upload handling |
| `validation.middleware.js` | Request validation before controller execution |

Middleware helps keep route definitions organized and avoids repeating common logic across controllers.

### 3.7 Validators Layer

**Directory:** `src/validators/`

The validation layer contains Zod schemas used to validate incoming authentication-related request data.

It helps ensure that requests follow the expected data structure before reaching controller logic.

### 3.8 Utilities Layer

**Directory:** `src/utils/`

This directory contains reusable helper functions and shared utilities.

| File | Responsibility |
|---|---|
| `AppError.js` | Custom application error representation |
| `generateOTP.js` | OTP generation |
| `sendEmail.js` | Reusable email-sending functionality |

## 4. Request Lifecycle

A typical API request follows this flow:

1. The client sends an HTTP request.
2. Express receives the request.
3. Security, CORS, and other global configurations are applied.
4. Uploaded static files are served directly when requested.
5. MongoDB and Redis connections are initialized or reused.
6. Request body parsing and global rate limiting are applied.
7. Express matches the requested API route.
8. Route-specific middleware executes, such as authentication, validation, or upload handling.
9. The corresponding controller processes the request.
10. Models interact with MongoDB when database operations are required.
11. The controller sends the HTTP response.
12. Errors are passed to the centralized error handler.

## 5. Service Initialization

The backend uses a shared initialization function for MongoDB and Redis connections.

The `connectServices` function initializes both services and reuses the same initialization promise across incoming requests.

This approach helps avoid unnecessary repeated connection attempts.

If initialization fails, the stored promise is cleared so a later request can attempt the connection again.

## 6. API Route Groups

### Authentication Routes

Base URL:

/auth

Main features:

- User registration.
- Email verification.
- Standard login.
- Google login.
- Profile picture upload.
- Profile updates.
- Password recovery.
- Password reset OTP verification.
- Current user retrieval.
- User search.
- Password changes.
- Logout from all devices.

### Messaging Routes

Base URL:

/messages

Main features:

- Sending anonymous messages.
- Retrieving received messages.
- Retrieving sent messages.
- Getting unread message counts.
- Retrieving message activity.
- Marking messages as read.
- Deleting messages.

For the complete endpoint reference, request examples, and response details, see `API_DOCUMENTATION.md`.

## 7. Security Architecture

The backend implements several security mechanisms:

- Helmet for HTTP security headers.
- CORS origin restrictions.
- JWT-based authentication.
- Password hashing.
- Zod request validation.
- Rate limiting for sensitive endpoints.
- Request body size restrictions.
- Protected routes using authentication middleware.
- File upload validation.
- Centralized error handling.

## 8. External Services

The application integrates with the following services:

| Service | Purpose |
|---|---|
| MongoDB | Persistent application data |
| Redis | Redis-based application services |
| Cloudinary | Profile image storage |
| Email Service | Verification and password recovery emails |
| Google Authentication | Google login integration |
| Vercel | Backend deployment |

## 9. Deployment Architecture

The backend supports two execution environments:

**Local Development**
- Express starts an HTTP server.
- The port is configured using the `PORT` environment variable.
- MongoDB and Redis are initialized before the server starts listening.

**Vercel Deployment**
- The Express application is exported as a module.
- Vercel handles incoming requests.
- Proxy trust is configured when running in the Vercel environment.
- Uploaded temporary files use the operating system temporary directory.

## 10. Related Documentation

- `README.md` – Project overview, installation, and setup.
- `API_DOCUMENTATION.md` – API endpoints and request/response details.
- `DATABASE_SCHEMA.md` – Database models and relationships.
- `AUTHENTICATION.md` – Authentication and authorization flow.
- `DEPLOYMENT.md` – Deployment configuration and instructions.
