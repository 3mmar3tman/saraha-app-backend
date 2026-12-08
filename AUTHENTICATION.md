# Saraha Backend – Authentication Documentation

## 1. Overview

The Saraha backend implements an authentication and authorization system using:

- JSON Web Tokens (JWT).
- Password hashing with bcrypt.
- Email verification using OTP.
- Google OAuth ID Token verification.
- Password recovery using OTP and secure reset tokens.
- Token versioning for session invalidation.

Authentication logic is primarily implemented in:

- `src/controllers/auth.controller.js`
- `src/middlewares/auth.middleware.js`
- `src/routes/auth.routes.js`

---

## 2. User Registration

**Endpoint:** `POST /auth/register`

The registration process creates a new user account and sends an email verification code.

### Workflow

1. Receive the user's name, email, and password.
2. Check that all required fields are provided.
3. Check whether the email already exists.
4. Hash the password using bcrypt with 10 salt rounds.
5. Generate a six-digit OTP.
6. Set the OTP expiration time to 10 minutes.
7. Create the user with `isVerified: false`.
8. Send the verification OTP to the user's email.
9. Return a successful registration response.

### Security Notes

- Passwords are never stored as plain text.
- Duplicate email registration is rejected.
- Newly registered users cannot log in until their email is verified.

---

## 3. Email Verification

**Endpoint:** `POST /auth/verify-email`

Email verification confirms ownership of the registered email address.

### Workflow

1. Receive the email and OTP.
2. Find the user using the email, OTP, and expiration date.
3. Reject invalid or expired OTPs.
4. Set `isVerified` to `true`.
5. Remove the verification OTP and expiration fields.
6. Return a successful verification response.

The verification OTP expires after 10 minutes.

---

## 4. Standard Login

**Endpoint:** `POST /auth/login`

Users can authenticate using their email and password.

### Workflow

1. Receive the email and password.
2. Find the user and explicitly retrieve the password field.
3. Compare the submitted password with the stored bcrypt hash.
4. Reject invalid credentials.
5. Check whether the user's email is verified.
6. Generate a JWT.
7. Return the JWT and basic user information.

### JWT Payload

{
  "id": "USER_OBJECT_ID",
  "tokenVersion": 0
}


### JWT Configuration

| Setting | Value |
|---|---|
| Signing algorithm | HS256 |
| Secret | `JWT_SECRET` |
| Expiration | `JWT_EXPIRES_IN` |
| Default expiration | `7d` |

The JWT is signed using the application's secret key.

---

## 5. Google Login

**Endpoint:** `POST /auth/googleLogin`

The application supports Google authentication using a Google ID Token.

### Workflow

1. Receive the Google ID Token from the client.
2. Verify the token using the configured Google OAuth client.
3. Validate the token audience against `GOOGLE_CLIENT_ID`.
4. Retrieve the Google account information.
5. Ensure that the Google email is verified.
6. Search for an existing user using the Google ID.
7. If no Google ID match exists, search using the email address.
8. Link the Google account to an existing matching user or create a new account.
9. Generate a JWT.
10. Return the JWT and user information.

### Account Linking

If a user already exists with the same verified email address, the Google account can be linked to that account.

If the email is already linked to a different Google account, the operation is rejected.

Google-created accounts are automatically marked as verified.

---

## 6. JWT Authentication Middleware

**File:** `src/middlewares/auth.middleware.js`

The `authMiddleware` protects routes that require an authenticated user.

### Authentication Workflow

1. Check that `JWT_SECRET` is configured.
2. Read the `Authorization` request header.
3. Require the `Bearer` authentication scheme.
4. Verify the JWT signature using the HS256 algorithm.
5. Validate the decoded payload.
6. Retrieve the user from MongoDB.
7. Compare the token version with the current database value.
8. Attach the authenticated user to `req.user`.
9. Continue to the next middleware or controller.

### Authorization Header

Protected requests must include:


Authorization: Bearer YOUR_JWT_TOKEN

### Token Version Validation

The middleware compares:


decoded.tokenVersion

with:

user.tokenVersion

If the values do not match, the request is rejected with:


{
  "success": false,
  "message": "Session expired. Please login again."
}

This mechanism allows the application to invalidate previously issued JWTs without waiting for their expiration.

### Authentication Errors

The middleware handles:

- Missing authentication header.
- Invalid Bearer token format.
- Invalid JWT signature.
- Expired JWT.
- Invalid JWT payload.
- Non-existing user.
- Invalid token version.

Authentication failures return HTTP `401 Unauthorized`.

---

## 7. Protected Routes

The authentication middleware is applied to endpoints that require a logged-in user.

These include:

- Profile picture upload.
- Profile updates.
- Current user information.
- User search.
- Password changes.
- Logout from all devices.
- All messaging operations.

The authenticated user is available through `req.user` inside subsequent middleware and controllers.

---

## 8. Forgot Password

**Endpoint:** `POST /auth/forgot-password`

This endpoint starts the password recovery process.

### Workflow

1. Receive the user's email address.
2. Search for the corresponding account.
3. Return a generic response regardless of whether the account exists.
4. Generate a password reset OTP.
5. Hash the OTP using SHA-256.
6. Store the hashed OTP in the database.
7. Set its expiration time to 10 minutes.
8. Clear any previously generated reset token.
9. Send the OTP to the user's email.

### Security Considerations

The API does not reveal whether an email address is registered.

The OTP is stored as a SHA-256 hash rather than plain text.

---

## 9. Verify Password Reset OTP

**Endpoint:** `POST /auth/verify-reset-otp`

This endpoint validates the password recovery OTP.

### Workflow

1. Receive the email and OTP.
2. Hash the submitted OTP using SHA-256.
3. Find the user using the email, hashed OTP, and expiration date.
4. Reject invalid or expired OTPs.
5. Generate a cryptographically secure random reset token.
6. Hash the reset token using SHA-256.
7. Store the hashed token in the database.
8. Set the reset token expiration to 10 minutes.
9. Clear the password reset OTP fields.
10. Return the original reset token to the client.

The client must use the returned reset token in the next password reset request.

---

## 10. Reset Password

**Endpoint:** `PATCH /auth/reset-password`

This endpoint allows a user to set a new password after successfully verifying the recovery OTP.

### Required Header


x-reset-token: YOUR_RESET_TOKEN


### Request Body

{
  "newPassword": "NewSecurePassword123"
}


### Workflow

1. Receive the reset token from the request header.
2. Receive the new password from the request body.
3. Ensure both values are provided.
4. Validate that the password contains at least 8 characters.
5. Hash the reset token using SHA-256.
6. Find the user with a matching, unexpired reset token.
7. Hash the new password using bcrypt with 12 salt rounds.
8. Atomically update the password, clear the reset token and its expiration, and increment `tokenVersion`.
9. Reject the request if the reset token was already consumed (prevents replay).
10. Return a successful response without a JWT.

Every previously issued JWT carries the old `tokenVersion` and is rejected by the authentication middleware. The user must log in again.

Reset tokens are single-use because their stored values are cleared after a successful password reset.

---

## 11. Change Password

**Endpoint:** `PATCH /auth/change-password`

This endpoint allows authenticated users to change their current password.

### Workflow

1. Retrieve the authenticated user.
2. Explicitly select the password field.
3. Check whether the account has a password.
4. Compare the submitted current password with the stored hash.
5. Reject incorrect current passwords.
6. Hash the new password using bcrypt with 12 salt rounds.
7. Atomically update the password and increment `tokenVersion`.
8. Sign a fresh JWT containing the new `tokenVersion` for the current device.
9. Return a successful response with the new JWT.

All other devices keep tokens with the old `tokenVersion` and are signed out on their next request. The current device remains logged in with the rotated token.

### Google-only Accounts

Google-only accounts may not have a locally stored password.

Such accounts cannot use the standard change-password process. They must use the password recovery flow to establish a password.

---

## 12. Logout from All Devices

**Endpoint:** `POST /auth/logout-all-devices`

This endpoint invalidates all previously issued JWTs for the authenticated user.

### Workflow

1. Authenticate the current request.
2. Increment the user's `tokenVersion` in MongoDB.
3. Return a successful logout response.

### Implementation


{
  $inc: {
    tokenVersion: 1
  }
}


Every previously issued token contains the older token version.

When those tokens are used again, the authentication middleware rejects them because their token version no longer matches the database.

The user must log in again to receive a token containing the new version.

### Single-Device Logout

Single-device logout is handled client-side by removing the stored JWT. Because JWTs are stateless, a copy of the token obtained before logout remains valid until it expires. Use logout-all-devices to revoke every issued token; per-device revocation would require storing per-session identifiers.

---

## 13. Authentication Security Summary

| Security Mechanism | Implementation |
|---|---|
| Password hashing | bcrypt |
| Password verification | bcrypt.compare |
| JWT signing | HS256 |
| JWT expiration | Configurable, default 7 days |
| JWT verification | jsonwebtoken |
| Email verification | Six-digit OTP |
| Password recovery OTP | SHA-256 hashed |
| Password reset token | Cryptographically secure random token, SHA-256 hashed in database |
| OTP expiration | 10 minutes |
| Reset token expiration | 10 minutes |
| Session invalidation | Token versioning on password change, password reset, and logout-all-devices |
| Protected endpoints | Authentication middleware |
| Google authentication | Google ID Token verification |

---

## 14. Authentication Endpoints Summary

| Method | Endpoint | Authentication |
|---|---|---|
| POST | `/auth/register` | Public |
| POST | `/auth/verify-email` | Public |
| POST | `/auth/login` | Public |
| POST | `/auth/googleLogin` | Public |
| POST | `/auth/forgot-password` | Public |
| POST | `/auth/verify-reset-otp` | Public |
| PATCH | `/auth/reset-password` | Reset token required |
| POST | `/auth/profile-picture` | JWT required |
| PATCH | `/auth/profile` | JWT required |
| GET | `/auth/me` | JWT required |
| GET | `/auth/search` | JWT required |
| PATCH | `/auth/change-password` | JWT required |
| POST | `/auth/logout-all-devices` | JWT required |

---

## 15. Important Implementation Notes

- Password changes, password resets, and logout-all-devices all increment `tokenVersion`.
- Password changes return a fresh JWT so the current device stays logged in; all other devices are invalidated.
- Password resets return no JWT, so every session is invalidated and the user must log in again.
- JWT authentication checks the user against MongoDB on each protected request.
- Sensitive user fields are excluded from normal Mongoose queries using `select: false`.
- The reset token is returned to the client only after successful OTP verification.

---

## 16. Related Documentation

- `README.md` – Project overview and setup.
- `ARCHITECTURE.md` – Backend architecture.
- `DATABASE_SCHEMA.md` – Database structure and relationships.
- `API_DOCUMENTATION.md` – API endpoints and request/response examples.
- `DEPLOYMENT.md` – Deployment configuration.
