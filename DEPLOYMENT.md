# Deployment Guide

This document explains how to configure and deploy the Saraha Backend API locally and on Vercel.

## 1. Production Environment

The backend is deployed on Vercel.

**Production API URL:**

https://saraha-app-backend-seven.vercel.app

**Health Check:**

`GET /`

Expected response:


{
  "message": "Saraha API is running"
}

## 2. Requirements

Before running the project, make sure you have:

- Node.js and npm installed.
- MongoDB database (local or MongoDB Atlas).
- Redis instance.
- Cloudinary account.
- Gmail account configured for application email delivery.
- Google OAuth Client ID.

## 3. Installation

Clone the repository:


git clone https://github.com/3mmar3tman/saraha-backend.git


Navigate to the project directory:


cd saraha-backend

Install dependencies:


npm install


## 4. Environment Variables

Create a `.env` file in the project root.

Configure the following variables:

| Variable | Description |
|---|---|
| `PORT` | Local server port. Defaults to 3000. |
| `MONGO_URI` | MongoDB connection string. |
| `REDIS_URL` | Redis connection URL. |
| `CLOUDINARY_URL` | Cloudinary connection URL. |
| `EMAIL` | Gmail address used to send application emails. |
| `EMAIL_PASSWORD` | Gmail App Password used for SMTP authentication. |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID. |
| `JWT_SECRET` | Secret used to sign and verify JWTs. |
| `JWT_EXPIRES_IN` | JWT expiration duration. Defaults to `7d`. |
| `CLIENT_URL` | Allowed frontend origin or comma-separated origins for CORS. |

Example structure (use your own credentials):


PORT=3000
MONGO_URI=your_mongodb_connection_string
REDIS_URL=your_redis_connection_url
CLOUDINARY_URL=your_cloudinary_url

EMAIL=your_email@gmail.com
EMAIL_PASSWORD=your_gmail_app_password

GOOGLE_CLIENT_ID=your_google_client_id

JWT_SECRET=your_strong_secret
JWT_EXPIRES_IN=7d

CLIENT_URL=http://localhost:5173


**Important security notes:**

- Never commit `.env` to GitHub.
- Never expose database credentials, Redis credentials, Cloudinary credentials, Gmail App Passwords, or JWT secrets.
- Use a Gmail App Password rather than your normal Gmail password.
- Use strong, unique secrets in production.
- Configure production credentials through Vercel Environment Variables.

## 5. Running Locally

Start the development server:

npm run dev


The API will run at:

`http://localhost:3000`

Start the production-style local server:


npm start


The project uses the following scripts:

| Command | Description |
|---|---|
| `npm run dev` | Starts the server using Nodemon. |
| `npm start` | Starts the server using Node.js. |

## 6. Deploying to Vercel

### Step 1: Import the Repository

1. Sign in to [Vercel](https://vercel.com/).
2. Select **Add New Project**.
3. Import the GitHub repository:

   `3mmar3tman/saraha-backend`

4. Configure the project using the backend repository root as the Root Directory.

### Step 2: Configure Environment Variables

Open:

**Project Settings → Environment Variables**

Add all required production variables:

- `MONGO_URI`
- `REDIS_URL`
- `CLOUDINARY_URL`
- `EMAIL`
- `EMAIL_PASSWORD`
- `GOOGLE_CLIENT_ID`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `CLIENT_URL`

Set `CLIENT_URL` to the deployed frontend origin:

`https://saraha-app-frontend-phi.vercel.app`

Add any additional frontend origins only when needed.

`PORT` is used for local execution. Vercel manages the production server environment.

`VERCEL` is automatically provided by Vercel and should not be manually configured.

### Step 3: Deploy

Deploy the project from Vercel.

Vercel installs dependencies using the project's `package.json` and starts the application through the configured deployment setup.

The Express application is exported from:

`src/server.js`

The application uses `module.exports = app` for the serverless deployment environment.

For local execution, the server starts with `app.listen()`.

### Step 4: Verify Deployment

After deployment, open:

`https://saraha-app-backend-seven.vercel.app/`

Expected response:


{
  "message": "Saraha API is running"
}


You can also test the authentication and message endpoints using the Postman collection linked in the main README.

## 7. External Services Configuration

### MongoDB

- Create a database using MongoDB Atlas or another MongoDB provider.
- Configure the production connection string in `MONGO_URI`.
- Ensure the database provider allows connections from the deployment environment.
- Keep database credentials private.

### Redis

- Create a Redis instance with a valid connection URL.
- Configure `REDIS_URL`.
- Ensure the Redis provider accepts connections from the deployment environment.

### Cloudinary

- Configure your Cloudinary account.
- Set `CLOUDINARY_URL` in the environment variables.
- The application uses Cloudinary to store profile images.
- Uploaded images are stored in the `saraha/profile` folder.

### Email Service

- Configure Gmail SMTP using a Gmail App Password.
- Set `EMAIL` and `EMAIL_PASSWORD`.
- The application uses Nodemailer to send verification and password-reset emails.

### Google OAuth

- Configure a Google OAuth Client ID.
- Set `GOOGLE_CLIENT_ID`.
- Use the same Client ID expected by the frontend Google Sign-In configuration.

## 8. Deployment Architecture

The production deployment uses the following services:

- **Vercel:** Hosts the Express API.
- **MongoDB:** Stores users and messages.
- **Redis:** Provides Redis-backed functionality.
- **Cloudinary:** Stores profile images.
- **Gmail SMTP:** Sends verification and password-reset emails.
- **Google OAuth:** Provides Google authentication.

The backend initializes MongoDB and Redis connections when requests arrive. A shared connection promise prevents unnecessary repeated initialization within the same running instance.

## 9. Important Production Considerations

- Configure all environment variables before deployment.
- Verify MongoDB and Redis connectivity.
- Configure the correct frontend origin in `CLIENT_URL`.
- Keep `JWT_SECRET` secure.
- Do not rely on local filesystem uploads for persistent production storage. Profile images are stored in Cloudinary.
- Review Vercel function logs when investigating production errors.
- Redeploy after changing production environment variables.

---

**Project:** Saraha Backend API  
**Runtime:** Node.js  
**Framework:** Express.js  
**Deployment Platform:** Vercel