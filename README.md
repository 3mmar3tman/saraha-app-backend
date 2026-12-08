# Saraha App – Backend

A secure RESTful API for the Saraha messaging application, built with Node.js, Express.js, MongoDB, and Redis.

The backend provides user authentication, email verification, password recovery, profile management, messaging functionality, and security protections.

## Features

### 1. Authentication & Authorization
- User registration and email verification using OTP.
- Secure password hashing using bcrypt.
- Login using JWT authentication.
- Google OAuth authentication.
- Protected routes using custom authentication middleware.
- JWT verification with an explicitly allowed algorithm (`HS256`).
- Database verification to ensure authenticated users still exist.
- Logout from all devices by invalidating existing sessions.

### 2. Password Recovery & Account Security
- Forgot password functionality.
- Secure OTP generation and email delivery.
- Hashed OTP storage using SHA-256.
- OTP expiration.
- Cryptographically secure password reset tokens.
- Hashed reset token storage.
- Single-use reset tokens with expiration.
- Generic password recovery responses to prevent account enumeration.
- Change password functionality.

### 3. User Profile Management
- Retrieve the authenticated user's profile.
- Update profile information.
- Search registered users.
- Upload profile pictures using Cloudinary.
- Store Cloudinary secure URLs and public IDs.
- Delete previous profile pictures after successful database updates.

### 4. Messaging System
- Send messages to registered users.
- Retrieve received messages.
- Retrieve sent messages.
- Mark messages as read.
- Delete received messages.
- Retrieve unread message counts.
- Retrieve message activity for the last 7 days.
- Paginated message retrieval.
- Sort messages by creation date.
- Restrict access to messages based on authenticated user ownership.

## Security & Backend Improvements

### 1. Input Validation
Implemented request validation using **Zod**.

Validation schemas include:
- registerSchema
- loginSchema
- googleLoginSchema
- verifyEmailSchema
- forgotPasswordSchema
- verifyResetOTPSchema
- resetPasswordSchema
- updateProfileSchema
- changePasswordSchema

Additional validation:
- Email normalization and validation.
- Password length and complexity requirements.
- OTP format validation (6 digits).
- Name length restrictions.
- Age validation.
- Rejection of unexpected request fields using .strict().
- Prevention of empty profile updates.
- Message content validation and length restrictions.
- MongoDB ObjectId validation.
- Pagination input validation.

### 2. Message Access Control
- Users can only access their own received and sent messages.
- Users cannot mark or delete messages they do not own.
- Users cannot send messages to their own accounts.
- Message queries are restricted using the authenticated user's ID.
- Received messages are anonymous: sender identity is never included in received-message or mark-as-read responses.

### 3. File Upload Security
- Cloudinary integration for profile picture storage.
- Image validation using file extensions and MIME types.
- Verification of actual image content using Magic Bytes.
- Support for JPG, JPEG, PNG, and WEBP formats only.
- Maximum upload size of 5 MB.
- Single-file upload restriction.
- Cleanup of newly uploaded images when database updates fail.
- Previous images are deleted only after successful database updates.

### 4. Database & Performance
- MongoDB integration using Mongoose.
- Redis Cloud integration.
- Database indexes for message queries:
  - receiver_1_createdAt_-1
  - sender_1_createdAt_-1
  - receiver_1_isRead_1
- Paginated database queries.
- Parallel execution of message count and retrieval queries using Promise.all().
- Mongoose validation and database error handling.

### 5. Security Middleware & API Protection
- Helmet.js for HTTP security headers.
- CORS protection with explicitly allowed frontend origins.
- Express Rate Limit for global and sensitive endpoints.
- JSON request body size restrictions.
- Protected API routes using authentication middleware.
- Centralized error handling.
- Generic production error responses.
- Handling of malformed JSON, Mongoose errors, duplicate MongoDB keys, and Multer upload errors.

#### Rate Limiting Configuration

| Endpoint Category | Rate Limit |
|---|---|
| Global API | 100 requests per minute |
| User Registration | 5 requests per hour |
| Login | 10 requests per 15 minutes |
| OTP Verification | 5 requests per 15 minutes |
| Forgot Password | 5 requests per hour |
| Profile Picture Upload | 10 requests per 15 minutes |

Excessive requests receive an HTTP 429 Too Many Requests response.

### 6. Email Security
- SMTP configuration using environment variables.
- Gmail integration through Nodemailer.
- No intentional logging of email passwords or SMTP credentials.
- Sanitized email delivery errors.
- Generic email failure messages.

### 7. Environment Variables & Git Protection
- Sensitive configuration stored in environment variables.
- .env files excluded through .gitignore.
- .env.example used to document required configuration.
- node_modules, logs, and generated files excluded from Git.
- No production credentials committed to the repository.

### 8. Dependency Security
- Dependency vulnerability checks using npm audit.
- Resolved the reported `minimatch` vulnerability using npm dependency overrides.
- Verified the installed dependency tree.
- Latest reported audit result: **0 vulnerabilities**.

## API Documentation

The API is organized into authentication and messaging endpoints.

**Base URL (Production):**


https://saraha-app-backend-seven.vercel.app

The following endpoint paths are relative to their respective router mounts.

### Authentication Endpoints

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| POST | `/auth/register` | No | Register a new user |
| POST | `/auth/verify-email` | No | Verify email using OTP |
| POST | `/auth/login` | No | Authenticate user |
| POST | `/auth/googleLogin` | No | Login using Google OAuth |
| POST | `/auth/forgot-password` | No | Request password reset |
| POST | `/auth/verify-reset-otp` | No | Verify password reset OTP |
| PATCH | `/auth/reset-password` | No | Reset account password |
| GET | `/auth/me` | Yes | Get current authenticated user |
| GET | `/auth/search` | Yes | Search registered users |
| PATCH | `/auth/profile` | Yes | Update user profile |
| POST | `/auth/profile-picture` | Yes | Upload profile picture |
| PATCH | `/auth/change-password` | Yes | Change account password |
| POST | `/auth/logout-all-devices` | Yes | Invalidate all active sessions |

### Message Endpoints

All message endpoints require JWT authentication.

| Method | Endpoint | Authentication | Description |
|---|---|---|---|
| POST | `/messages` | Yes | Send a message |
| GET | `/messages/my-messages` | Yes | Retrieve received messages |
| GET | `/messages/sent-messages` | Yes | Retrieve sent messages |
| GET | `/messages/unread-count` | Yes | Get unread messages count |
| GET | `/messages/activity` | Yes | Get message activity for the last 7 days |
| PATCH | `/messages/:messageId/read` | Yes | Mark a message as read |
| DELETE | `/messages/:messageId` | Yes | Delete a received message |

#### Received Message Response (Anonymous)

`GET /messages/my-messages` and `PATCH /messages/:messageId/read` never expose sender identity. Each message in `data` contains only:

```json
{
  "_id": "67a1f0c2e4b0a1b2c3d4e5f6",
  "content": "Hello there",
  "isRead": false,
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

The `sender`, `receiver`, and `updatedAt` fields are intentionally omitted. This is a breaking change for clients that previously relied on the populated `sender` object or the `receiver` field in received-message responses.

`GET /messages/sent-messages` is unchanged: because the caller authored those messages, each item still includes `sender` (the caller's ID) and the populated `receiver` (`_id`, `name`, `profilePicture`).

### Authentication Header

Protected endpoints require a JWT access token.

Authorization: Bearer YOUR_ACCESS_TOKEN

### Profile Picture Upload

The profile picture endpoint accepts `multipart/form-data`.

| Field | Type | Description |
|---|---|---|
| `profilePicture` | File | Profile image (JPG, JPEG, PNG, or WEBP) |

Maximum file size: **5 MB**.

### Complete Postman Documentation

The Postman collection includes request bodies, headers, authentication requirements, and response examples for testing the API.

**[View Saraha API Documentation on Postman](https://satellite-candidate-13369262-s-team.postman.co/workspace/assignment_5~852d63fb-8a3f-4ca0-8d22-f1682dbba3da/collection/34354335-a348a638-fcc2-47fa-9418-f569335b56b9?action=share&source=copy-link&creator=34354335)**

## Installation & Setup

### 1. Clone the Repository

git clone https://github.com/3mmar3tman/saraha-backend.git

### 2. Navigate to the Project Directory

cd saraha-backend

### 3. Install Dependencies

npm install

### 4. Configure Environment Variables

Create a `.env` file in the backend root directory.

Use `.env.example` as a reference and configure the required values for:

- MongoDB connection.
- Redis Cloud connection.
- JWT secret.
- Email SMTP configuration.
- Google OAuth credentials.
- Cloudinary configuration.
- Server port.
- Frontend allowed origins.

Never commit your actual `.env` file or expose private credentials.

### 5. Run the Application

Use the development or production script defined in `package.json`.

For example, if the development script is configured:

npm run dev

## Technologies Used

| Technology | Purpose |
|---|---|
| Node.js | JavaScript runtime |
| Express.js | REST API framework |
| MongoDB | NoSQL database |
| Mongoose | MongoDB object modeling |
| Redis Cloud | Redis integration |
| JWT | Authentication |
| bcrypt | Password hashing |
| Zod | Request validation |
| Nodemailer | Email delivery |
| Multer | File upload handling |
| file-type | File content detection |
| Cloudinary | Profile image storage |
| Helmet.js | HTTP security headers |
| Express Rate Limit | API rate limiting |
| Google OAuth | Google authentication |

## Deployment

The backend is deployed on Vercel.

**Production API:**

https://saraha-app-backend-seven.vercel.app

## Security Testing

Security-related behavior was tested using Postman.

| Test Case | Expected Result |
|---|---|
| Upload valid JPG image | Accepted |
| Upload valid PNG image | Accepted |
| Upload valid WEBP image | Accepted |
| Upload PDF file | Rejected |
| Upload PDF renamed to `.jpg` | Rejected |
| Upload image larger than 5 MB | Rejected |
| Upload multiple files | Rejected |
| Send request from a disallowed Origin | CORS rejection |
| Exceed global rate limit | HTTP 429 |
| Exceed login rate limit | HTTP 429 |
| Exceed OTP rate limit | HTTP 429 |
| Send malformed JSON | HTTP 400 |
| Trigger internal error in production | Generic HTTP 500 response |
| Replace existing profile picture | New image saved and old image cleaned up |

## Security Notes

Security measures are designed to reduce common API risks, including brute-force attempts, unauthorized access, malformed requests, account enumeration, and malicious file uploads.

For production environments, HTTPS, secure environment configuration, monitoring, regular dependency audits, and appropriate infrastructure-level protections are recommended.

## License

This project is available for educational and portfolio purposes.