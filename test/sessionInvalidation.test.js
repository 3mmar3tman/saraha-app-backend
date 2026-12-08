const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");

process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.JWT_EXPIRES_IN = "1h";

const User = require("../src/models/user.model");
const {
  login,
  googleLogin,
  changePassword,
  resetPassword,
  logoutAllDevices,
} = require("../src/controllers/auth.controller");
const authMiddleware = require("../src/middlewares/auth.middleware");
const googleClient = require("../src/config/google.config");

const createResponse = () => ({
  statusCode: 200,
  body: undefined,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

const signToken = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1h" });

const decodeToken = (token) => jwt.verify(token, process.env.JWT_SECRET);

const withBcrypt = async (
  { compareResult = true, hashValue = "hashed-password" },
  fn
) => {
  const originalCompare = bcrypt.compare;
  const originalHash = bcrypt.hash;

  bcrypt.compare = async () => compareResult;
  bcrypt.hash = async () => hashValue;

  try {
    return await fn();
  } finally {
    bcrypt.compare = originalCompare;
    bcrypt.hash = originalHash;
  }
};

const runChangePassword = async ({ body, user, updatedUser }) => {
  const originalFindById = User.findById;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const captured = {};

  User.findById = () => ({
    select: async () => user,
  });

  User.findByIdAndUpdate = async (id, update, options) => {
    captured.called = true;
    captured.id = id;
    captured.update = update;
    captured.options = options;
    return updatedUser;
  };

  try {
    const res = createResponse();
    let nextError;

    await changePassword(
      { user: { id: user._id }, body },
      res,
      (error) => {
        nextError = error;
      }
    );

    return { res, nextError, captured };
  } finally {
    User.findById = originalFindById;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
};

const runResetPassword = async ({ resetToken, newPassword, user, updatedUser }) => {
  const originalFindOne = User.findOne;
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  const captured = {};

  User.findOne = () => ({
    select: async () => user,
  });

  User.findOneAndUpdate = async (filter, update, options) => {
    captured.called = true;
    captured.filter = filter;
    captured.update = update;
    captured.options = options;
    return updatedUser;
  };

  try {
    const res = createResponse();
    let nextError;

    await resetPassword(
      {
        headers: resetToken ? { "x-reset-token": resetToken } : {},
        body: { newPassword },
      },
      res,
      (error) => {
        nextError = error;
      }
    );

    return { res, nextError, captured };
  } finally {
    User.findOne = originalFindOne;
    User.findOneAndUpdate = originalFindOneAndUpdate;
  }
};

const runMiddleware = async ({ token, user }) => {
  const originalFindById = User.findById;

  User.findById = async () => user;

  try {
    const req = {
      headers: { authorization: `Bearer ${token}` },
    };
    const res = createResponse();
    let nextCalled = false;

    await authMiddleware(req, res, () => {
      nextCalled = true;
    });

    return { req, res, nextCalled };
  } finally {
    User.findById = originalFindById;
  }
};

test("changePassword atomically bumps tokenVersion and returns a token with the new version", async () => {
  const user = { _id: "user-1", password: "old-hash", tokenVersion: 4 };

  const { res, nextError, captured } = await withBcrypt({}, () =>
    runChangePassword({
      body: {
        currentPassword: "OldPassword1",
        newPassword: "NewPassword1",
      },
      user,
      updatedUser: { _id: "user-1", tokenVersion: 5 },
    })
  );

  assert.equal(nextError, undefined);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.token);

  assert.deepEqual(captured.update, {
    $set: { password: "hashed-password" },
    $inc: { tokenVersion: 1 },
  });
  assert.equal(captured.options.new, true);

  const decoded = decodeToken(res.body.token);
  assert.equal(decoded.id, "user-1");
  assert.equal(decoded.tokenVersion, 5);
});

test("a token issued before changePassword is rejected while the rotated token works", async () => {
  let storedUser = { _id: "user-1", password: "old-hash", tokenVersion: 0 };
  const oldToken = signToken({ id: "user-1", tokenVersion: 0 });

  const originalFindById = User.findById;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;

  User.findById = () => ({
    ...storedUser,
    select: async () => ({ ...storedUser }),
  });

  User.findByIdAndUpdate = async () => {
    storedUser = { _id: "user-1", tokenVersion: 1 };
    return storedUser;
  };

  try {
    const res = createResponse();
    let nextError;

    await withBcrypt({}, async () => {
      await changePassword(
        {
          user: { id: "user-1" },
          body: {
            currentPassword: "OldPassword1",
            newPassword: "NewPassword1",
          },
        },
        res,
        (error) => {
          nextError = error;
        }
      );
    });

    assert.equal(nextError, undefined);
    assert.ok(res.body.token);

    const oldResult = await runMiddleware({
      token: oldToken,
      user: { _id: "user-1", tokenVersion: 1 },
    });

    assert.equal(oldResult.nextCalled, false);
    assert.equal(oldResult.res.statusCode, 401);
    assert.equal(
      oldResult.res.body.message,
      "Session expired. Please login again."
    );

    const newResult = await runMiddleware({
      token: res.body.token,
      user: { _id: "user-1", tokenVersion: 1 },
    });

    assert.equal(newResult.nextCalled, true);
  } finally {
    User.findById = originalFindById;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
});

test("changePassword rejects an incorrect current password without rotating tokenVersion", async () => {
  const { res, nextError, captured } = await withBcrypt(
    { compareResult: false },
    () =>
      runChangePassword({
        body: {
          currentPassword: "WrongPassword1",
          newPassword: "NewPassword1",
        },
        user: { _id: "user-1", password: "old-hash", tokenVersion: 2 },
        updatedUser: null,
      })
  );

  assert.equal(captured.called, undefined);
  assert.ok(nextError);
  assert.equal(nextError.statusCode, 400);
  assert.equal(nextError.message, "Current password is incorrect");
  assert.equal(res.body, undefined);
});

test("resetPassword atomically bumps tokenVersion, consumes the reset token, and returns no JWT", async () => {
  const resetToken = "raw-reset-token";
  const hashedResetToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  const { res, nextError, captured } = await withBcrypt({}, () =>
    runResetPassword({
      resetToken,
      newPassword: "NewPassword1",
      user: { _id: "user-2", tokenVersion: 3 },
      updatedUser: { _id: "user-2", tokenVersion: 4 },
    })
  );

  assert.equal(nextError, undefined);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.token, undefined);

  assert.equal(captured.filter._id, "user-2");
  assert.equal(captured.filter.passwordResetToken, hashedResetToken);
  assert.ok(captured.filter.passwordResetTokenExpires.$gt instanceof Date);

  assert.deepEqual(captured.update, {
    $set: {
      password: "hashed-password",
      passwordResetToken: null,
      passwordResetTokenExpires: null,
    },
    $inc: { tokenVersion: 1 },
  });
  assert.equal(captured.options.new, true);

  assert.ok(res.body.message.toLowerCase().includes("login again"));
});

test("a token issued before resetPassword is rejected after the reset", async () => {
  const resetToken = "raw-reset-token";
  const oldToken = signToken({ id: "user-2", tokenVersion: 0 });

  const originalFindOne = User.findOne;
  const originalFindOneAndUpdate = User.findOneAndUpdate;

  User.findOne = () => ({
    select: async () => ({ _id: "user-2", tokenVersion: 0 }),
  });

  User.findOneAndUpdate = async () => ({
    _id: "user-2",
    tokenVersion: 1,
  });

  try {
    const res = createResponse();
    let nextError;

    await withBcrypt({}, async () => {
      await resetPassword(
        {
          headers: { "x-reset-token": resetToken },
          body: { newPassword: "NewPassword1" },
        },
        res,
        (error) => {
          nextError = error;
        }
      );
    });

    assert.equal(nextError, undefined);
    assert.equal(res.body.token, undefined);

    const result = await runMiddleware({
      token: oldToken,
      user: { _id: "user-2", tokenVersion: 1 },
    });

    assert.equal(result.nextCalled, false);
    assert.equal(result.res.statusCode, 401);
  } finally {
    User.findOne = originalFindOne;
    User.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("resetPassword rejects an invalid or expired reset token without updating the user", async () => {
  const { nextError, captured } = await withBcrypt({}, () =>
    runResetPassword({
      resetToken: "invalid-reset-token",
      newPassword: "NewPassword1",
      user: null,
      updatedUser: null,
    })
  );

  assert.equal(captured.called, undefined);
  assert.ok(nextError);
  assert.equal(nextError.statusCode, 400);
  assert.equal(nextError.message, "Invalid or expired reset token");
});

test("logoutAllDevices increments tokenVersion", async () => {
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const captured = {};

  User.findByIdAndUpdate = async (id, update, options) => {
    captured.id = id;
    captured.update = update;
    captured.options = options;
    return { _id: id, tokenVersion: 1 };
  };

  try {
    const res = createResponse();
    let nextError;

    await logoutAllDevices(
      { user: { _id: "user-1" } },
      res,
      (error) => {
        nextError = error;
      }
    );

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(captured.update, { $inc: { tokenVersion: 1 } });
    assert.equal(captured.id, "user-1");
  } finally {
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
});

test("logoutAllDevices invalidates tokens issued before the increment", async () => {
  const oldToken = signToken({ id: "user-1", tokenVersion: 2 });
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;

  User.findByIdAndUpdate = async (id) => ({
    _id: id,
    tokenVersion: 3,
  });

  try {
    const res = createResponse();
    let nextError;

    await logoutAllDevices(
      { user: { _id: "user-1" } },
      res,
      (error) => {
        nextError = error;
      }
    );

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);

    const result = await runMiddleware({
      token: oldToken,
      user: { _id: "user-1", tokenVersion: 3 },
    });

    assert.equal(result.nextCalled, false);
    assert.equal(result.res.statusCode, 401);
    assert.equal(
      result.res.body.message,
      "Session expired. Please login again."
    );
  } finally {
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
});

test("authMiddleware accepts the current version and rejects older or unversioned tokens", async () => {
  const currentToken = signToken({ id: "user-1", tokenVersion: 1 });
  const oldToken = signToken({ id: "user-1", tokenVersion: 0 });
  const legacyToken = signToken({ id: "user-1" });

  const current = await runMiddleware({
    token: currentToken,
    user: { _id: "user-1", tokenVersion: 1 },
  });
  assert.equal(current.nextCalled, true);
  assert.equal(current.req.user.tokenVersion, 1);

  const old = await runMiddleware({
    token: oldToken,
    user: { _id: "user-1", tokenVersion: 1 },
  });
  assert.equal(old.nextCalled, false);
  assert.equal(old.res.statusCode, 401);
  assert.equal(old.res.body.message, "Session expired. Please login again.");

  const legacy = await runMiddleware({
    token: legacyToken,
    user: { _id: "user-1", tokenVersion: 0 },
  });
  assert.equal(legacy.nextCalled, false);
  assert.equal(legacy.res.statusCode, 401);
});

test("login still issues a token containing the current tokenVersion", async () => {
  const originalFindOne = User.findOne;

  User.findOne = () => ({
    select: async () => ({
      _id: "user-1",
      name: "Alice",
      email: "alice@example.com",
      isVerified: true,
      password: "stored-hash",
      tokenVersion: 5,
    }),
  });

  try {
    const res = createResponse();
    let nextError;

    await withBcrypt({}, async () => {
      await login(
        { body: { email: "alice@example.com", password: "Password1" } },
        res,
        (error) => {
          nextError = error;
        }
      );
    });

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);

    const decoded = decodeToken(res.body.token);
    assert.equal(decoded.id, "user-1");
    assert.equal(decoded.tokenVersion, 5);
  } finally {
    User.findOne = originalFindOne;
  }
});

test("googleLogin still issues a token containing the current tokenVersion", async () => {
  const originalFindOne = User.findOne;
  const originalVerifyIdToken = googleClient.verifyIdToken;

  googleClient.verifyIdToken = async () => ({
    getPayload: () => ({
      sub: "google-1",
      name: "Alice",
      email: "alice@example.com",
      email_verified: true,
    }),
  });

  User.findOne = async (filter) => {
    if (filter.googleId) {
      return {
        _id: "user-1",
        name: "Alice",
        email: "alice@example.com",
        isVerified: true,
        tokenVersion: 2,
      };
    }

    return null;
  };

  try {
    const res = createResponse();
    let nextError;

    await googleLogin(
      { body: { idToken: "google-id-token" } },
      res,
      (error) => {
        nextError = error;
      }
    );

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);

    const decoded = decodeToken(res.body.token);
    assert.equal(decoded.id, "user-1");
    assert.equal(decoded.tokenVersion, 2);
  } finally {
    User.findOne = originalFindOne;
    googleClient.verifyIdToken = originalVerifyIdToken;
  }
});
