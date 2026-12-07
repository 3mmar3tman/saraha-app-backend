# Saraha Backend – Database Schema Documentation

## 1. Overview

The Saraha application uses MongoDB as its primary database and Mongoose as its Object Data Modeling (ODM) library.

The database currently contains two main collections:

- `users` – Stores user accounts, authentication data, and profile information.
- `messages` – Stores anonymous messages and their sender/receiver relationships.

Both schemas use Mongoose timestamps to automatically maintain creation and update dates.


## 2. User Model

**File:** `src/models/user.model.js`

**Collection:** `users`

The User model stores account information, authentication credentials, email verification data, profile information, and password recovery data.

### Fields

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `_id` | ObjectId | Yes | Auto-generated | Unique user identifier |
| `name` | String | Yes | — | User's display name |
| `email` | String | Yes | — | User's unique email address |
| `googleId` | String | No | — | Google account identifier |
| `password` | String | No | — | Hashed account password |
| `age` | Number | No | — | User's age |
| `isVerified` | Boolean | No | `false` | Email verification status |
| `otp` | String | No | — | Email verification OTP |
| `otpExpires` | Date | No | — | Email verification OTP expiration |
| `profilePicture` | String | No | `null` | Profile picture URL |
| `profilePicturePublicId` | String | No | `null` | Cloudinary public ID |
| `passwordResetOTP` | String | No | `null` | Password recovery OTP |
| `passwordResetOTPExpires` | Date | No | `null` | Password recovery OTP expiration |
| `passwordResetToken` | String | No | `null` | Password reset token |
| `passwordResetTokenExpires` | Date | No | `null` | Password reset token expiration |
| `tokenVersion` | Number | No | `0` | Token version used for session invalidation |
| `createdAt` | Date | Auto | Auto-generated | Account creation timestamp |
| `updatedAt` | Date | Auto | Auto-generated | Last account update timestamp |

### Schema Configuration

- `name`: Required and automatically trimmed.
- `email`: Required, unique, lowercase, and trimmed.
- `googleId`: Unique with a sparse index, allowing documents without a Google ID.
- `password`: Optional and excluded from query results by default.
- `isVerified`: Defaults to `false`.
- Sensitive OTP and password reset fields use `select: false`.
- `profilePicture` and `profilePicturePublicId` default to `null`.
- `tokenVersion` defaults to `0`.
- Timestamps are enabled.

### Authentication Notes

The password field is optional, allowing accounts authenticated through Google to exist without a locally stored password.

Sensitive authentication and recovery fields are excluded from normal Mongoose query results using `select: false`.

The `tokenVersion` field supports invalidating previously issued authentication tokens when the token version is changed.


## 3. Message Model

**File:** `src/models/message.model.js`

**Collection:** `messages`

The Message model stores messages sent between users.

### Fields

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `_id` | ObjectId | Yes | Auto-generated | Unique message identifier |
| `sender` | ObjectId | No | `null` | Reference to the sender |
| `receiver` | ObjectId | Yes | — | Reference to the receiving user |
| `content` | String | Yes | — | Message content |
| `isRead` | Boolean | No | `false` | Indicates whether the message has been read |
| `createdAt` | Date | Auto | Auto-generated | Message creation timestamp |
| `updatedAt` | Date | Auto | Auto-generated | Last message update timestamp |

### Schema Configuration

- `sender` references the `User` model.
- `sender` defaults to `null`, supporting anonymous messages.
- `receiver` is required and references the `User` model.
- `content` is required and automatically trimmed.
- Message content has a maximum length of 1000 characters.
- `isRead` defaults to `false`.
- Timestamps are enabled.

### Message Relationships

Each message belongs to a receiver and may optionally reference a sender.

The `sender` field can be `null` when the message is anonymous.

The `receiver` field always references an existing user at the application level.


## 4. Database Relationships

The application uses MongoDB ObjectId references to represent relationships between users and messages.

### User and Message Relationship

- One user can receive multiple messages.
- One user can send multiple messages.
- Every message must have a receiver.
- A message may have a sender or remain anonymous.

### Relationship Diagram


              User
               |
       -----------------
       |               |
    Sender          Receiver
       |               |
       -------- Message

The `sender` and `receiver` fields both reference the `User` collection.


## 5. Database Indexes

The Message model defines three compound indexes to improve query performance.

| Index | Purpose |
|---|---|
| `{ receiver: 1, createdAt: -1 }` | Retrieve received messages ordered by newest first |
| `{ sender: 1, createdAt: -1 }` | Retrieve sent messages ordered by newest first |
| `{ receiver: 1, isRead: 1 }` | Improve unread message count queries |

### Index Explanation

**Received Messages**

messageSchema.index({ receiver: 1, createdAt: -1 });

Optimizes queries that retrieve messages belonging to a specific receiver, sorted by creation date in descending order.

**Sent Messages**

messageSchema.index({ sender: 1, createdAt: -1 });

Optimizes queries that retrieve messages sent by a specific user, sorted by newest first.

**Unread Messages**

messageSchema.index({ receiver: 1, isRead: 1 });

Helps improve queries that count unread messages for a specific receiver.

---

## 6. Data Validation and Constraints

The schemas define the following database-level constraints:

### User
- Name is required.
- Email is required and unique.
- Email is stored in lowercase.
- Google ID is unique when present.
- Password is optional.
- Email verification defaults to `false`.

### Message
- Receiver is required.
- Content is required.
- Content is trimmed.
- Content cannot exceed 1000 characters.
- Sender can be `null`.
- Read status defaults to `false`.

Additional request validation is handled separately through the application's validation middleware and Zod schemas.

---

## 7. Security Considerations

The database schema includes several security-related design decisions:

- Password fields are excluded from normal query results.
- OTP and password reset fields are excluded from normal query results.
- Email addresses are normalized to lowercase.
- Anonymous messages can have a `null` sender.
- Token versioning supports session invalidation.

Sensitive values should never be exposed through API responses.

---

## 8. Related Documentation

- `README.md` – Project overview and setup instructions.
- `ARCHITECTURE.md` – Backend architecture and request lifecycle.
- `API_DOCUMENTATION.md` – API endpoints and request/response details.
- `AUTHENTICATION.md` – Authentication and authorization flows.
- `DEPLOYMENT.md` – Deployment configuration and instructions.
