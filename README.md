## Security & Backend Improvements

This project includes a secure authentication system, password recovery, message management, input validation, access control, and security hardening using Node.js, Express.js, MongoDB, and Redis.

### 1. Authentication & Authorization

- User registration with email validation.
- Password hashing using bcrypt.
- Email verification using OTP.
- Login using JWT authentication.
- Google OAuth authentication.
- Protected routes using custom authentication middleware.
- JWT verification with an explicitly allowed algorithm (`HS256`).
- Database verification to ensure the authenticated user still exists.
- Standardized Bearer token authentication.

### 2. Password Recovery

- Forgot Password functionality.
- Secure OTP generation and email delivery.
- Hashed OTP storage using SHA-256.
- OTP expiration.
- Reset token generation using cryptographically secure random bytes.
- Hashed reset token storage.
- Reset token expiration and single-use behavior.
- Password reset with bcrypt hashing.
- Generic forgot-password responses to prevent account enumeration.

### 3. Input Validation & Security

Implemented request validation using **Zod**.

Validation schemas include:

- `registerSchema`
- `loginSchema`
- `googleLoginSchema`
- `verifyEmailSchema`
- `forgotPasswordSchema`
- `verifyResetOTPSchema`
- `resetPasswordSchema`
- `updateProfileSchema`

Additional validation features:

- Email normalization and validation.
- Password length and complexity requirements.
- OTP format validation (6 digits).
- Name length restrictions.
- Age validation.
- Rejection of unexpected request fields using `.strict()`.
- Prevention of empty profile updates.
- Message content validation and length restrictions.
- MongoDB ObjectId validation.
- Pagination input validation.

### 4. Message Management & Access Control

- Send messages to registered users.
- Retrieve received messages.
- Retrieve sent messages.
- Mark messages as read.
- Delete received messages.
- Retrieve unread message counts.
- Pagination for received and sent messages.
- Sorting messages by creation date.
- Prevent users from accessing messages belonging to other users.
- Prevent users from marking or deleting messages they do not own.
- Prevent sending messages to the same account.
- Restrict message queries using the authenticated user's ID.

### 5. Profile Management

- Update user profile information.
- Upload profile pictures.
- Protect profile endpoints using JWT authentication.
- Restrict profile updates to permitted fields.
- Validate uploaded image extensions and MIME types.
- Verify actual image content using Magic Bytes.
- Allow JPG, JPEG, PNG, and WEBP formats only.
- Restrict profile picture uploads to a maximum size of 5 MB.
- Allow only one uploaded file per request.
- Generate unique filenames to prevent filename collisions.
- Safely remove newly uploaded files when database updates fail.
- Delete previous profile pictures only after successful database updates.
- Restrict file deletion to the profile upload directory.

### 6. Database & Performance

- MongoDB integration using Mongoose.
- Redis Cloud integration.
- Database indexes for message queries:
  - `receiver_1_createdAt_-1`
  - `sender_1_createdAt_-1`
  - `receiver_1_isRead_1`
- Paginated database queries.
- Parallel execution of message count and retrieval queries using `Promise.all()`.
- Mongoose validation and database error handling.

### 7. Security Middleware & API Protection

- **Helmet.js** for HTTP security headers.
- **CORS protection** with explicitly allowed frontend origins.
- **Express Rate Limit** for global and sensitive authentication endpoints.
- JSON request body size restrictions.
- Centralized error handling.
- Protected API routes using authentication middleware.
- Generic production error responses to prevent exposing internal implementation details.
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

Excessive requests receive an HTTP `429 Too Many Requests` response.

### 8. Email Security

- SMTP configuration using environment variables.
- Gmail integration through Nodemailer.
- No intentional logging of email passwords or SMTP credentials.
- Sanitized email delivery errors.
- Generic email failure messages to avoid exposing sensitive SMTP information.

### 9. Environment Variables & Git Protection

- Sensitive configuration stored in environment variables.
- `.env` and `.env.*` files excluded through `.gitignore`.
- `.env.example` used to document required configuration without exposing actual credentials.
- `node_modules`, uploaded files, logs, and other generated files excluded from Git.

### 10. Security Testing

Security-related behavior was tested using **Postman**.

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

### 11. Dependency Security

- Dependency vulnerability checks using `npm audit`.
- Resolved the reported `minimatch` vulnerability using npm dependency overrides.
- Verified the installed dependency tree.
- Latest audit result: **0 vulnerabilities**.

### 12. API Endpoints

#### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/register` | Register a new user |
| POST | `/auth/verify-email` | Verify email using OTP |
| POST | `/auth/login` | User login |
| POST | `/auth/googleLogin` | Google authentication |
| POST | `/auth/forgot-password` | Request password reset |
| POST | `/auth/verify-reset-otp` | Verify password reset OTP |
| PATCH | `/auth/reset-password` | Reset password |
| PATCH | `/auth/profile` | Update user profile |
| POST | `/auth/profile-picture` | Upload profile picture |

#### Messages

All message endpoints require authentication.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/messages` | Send a message |
| GET | `/messages/my-messages` | Get received messages |
| GET | `/messages/sent-messages` | Get sent messages |
| GET | `/messages/unread-count` | Get unread messages count |
| PATCH | `/messages/:messageId/read` | Mark a message as read |
| DELETE | `/messages/:messageId` | Delete a received message |

### 13. Technologies Used

- Node.js
- Express.js
- MongoDB
- Mongoose
- Redis
- JSON Web Tokens (JWT)
- bcrypt
- Zod
- Nodemailer
- Multer
- file-type
- Helmet
- Express Rate Limit
- Google OAuth

### Security Notes

Security measures are designed to reduce common API risks, including brute-force attempts, unauthorized access, malformed requests, and malicious file uploads.

For production deployment, HTTPS, secure environment configuration, monitoring, regular dependency audits, and appropriate infrastructure-level protections are also recommended.