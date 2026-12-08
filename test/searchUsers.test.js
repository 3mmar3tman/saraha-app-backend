const test = require("node:test");
const assert = require("node:assert/strict");

const escapeRegex = require("../src/utils/escapeRegex");
const { searchUsersSchema } = require("../src/validators/auth.validation");
const validate = require("../src/middlewares/validation.middleware");
const validateQuery = validate.validateQuery;
const { searchUsers } = require("../src/controllers/auth.controller");
const User = require("../src/models/user.model");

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

const runSearch = async ({ query, validatedQuery, user }) => {
  const originalFind = User.find;
  const captured = {};

  User.find = (filter) => {
    captured.filter = filter;

    return {
      select(value) {
        captured.select = value;
        return this;
      },
      async limit(value) {
        captured.limit = value;
        return [{ _id: "user-1", name: "Alice", profilePicture: null }];
      },
    };
  };

  try {
    const res = createResponse();
    let nextError;

    await searchUsers(
      {
        query,
        validatedQuery,
        user: user || { id: "current-user" },
      },
      res,
      (error) => {
        nextError = error;
      }
    );

    return { res, nextError, captured };
  } finally {
    User.find = originalFind;
  }
};

test("escapeRegex preserves normal text and escapes regex metacharacters", () => {
  assert.equal(escapeRegex("Alice"), "Alice");
  assert.equal(escapeRegex(".*"), "\\.\\*");
  assert.equal(escapeRegex("^a"), "\\^a");
  assert.equal(escapeRegex("ali|bob"), "ali\\|bob");
  assert.equal(escapeRegex("(a+)+$"), "\\(a\\+\\)\\+\\$");
  assert.equal(escapeRegex("[a-z]+"), "\\[a-z\\]\\+");
  assert.equal(escapeRegex("\\d"), "\\\\d");
});

test("escaped input remains a case-insensitive literal substring search", () => {
  const normal = new RegExp(escapeRegex("ali"), "i");

  assert.equal(normal.test("Alice"), true);
  assert.equal(normal.test("Malik"), true);
  assert.equal(normal.test("Bob"), false);

  for (const pattern of [".*", "^a", "ali|bob", "(a+)+$", "[a-z]+"]) {
    const literal = new RegExp(escapeRegex(pattern), "i");

    assert.equal(
      literal.test("Alice"),
      false,
      `${pattern} must not be interpreted as a regex`
    );
    assert.equal(
      literal.test(pattern),
      true,
      `${pattern} must match itself literally`
    );
  }
});

test("searchUsersSchema accepts normal input and enforces the 50 character limit", () => {
  assert.deepEqual(searchUsersSchema.parse({ name: "  Alice  " }), {
    name: "Alice",
  });
  assert.equal(searchUsersSchema.safeParse({ name: "a" }).success, true);
  assert.equal(
    searchUsersSchema.safeParse({ name: "a".repeat(50) }).success,
    true
  );

  for (const payload of [
    {},
    { name: "" },
    { name: "   " },
    { name: ["Alice", "Bob"] },
    { name: 123 },
    { name: "a".repeat(51) },
  ]) {
    assert.equal(
      searchUsersSchema.safeParse(payload).success,
      false,
      `Expected invalid payload: ${JSON.stringify(payload)}`
    );
  }
});

test("validateQuery normalizes valid queries and rejects malformed ones with 400", () => {
  const middleware = validateQuery(searchUsersSchema);

  const req = { query: { name: "  Alice  " } };
  const res = createResponse();
  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.deepEqual(req.validatedQuery, { name: "Alice" });

  for (const name of [undefined, "", "   ", ["Alice", "Bob"], "a".repeat(51)]) {
    const badReq = { query: name === undefined ? {} : { name } };
    const badRes = createResponse();
    let badNextCalled = false;

    middleware(badReq, badRes, () => {
      badNextCalled = true;
    });

    assert.equal(badNextCalled, false);
    assert.equal(badRes.statusCode, 400);
    assert.equal(badRes.body.success, false);
    assert.equal(badRes.body.message, "Validation failed");
    assert.ok(Array.isArray(badRes.body.errors));
  }
});

test("searchUsers uses req.validatedQuery.name, escapes it, and keeps restrictions", async () => {
  const normal = await runSearch({
    query: { name: ".*" },
    validatedQuery: { name: "Ali" },
  });

  assert.equal(normal.nextError, undefined);
  assert.equal(normal.res.statusCode, 200);
  assert.deepEqual(normal.captured.filter, {
    name: { $regex: "Ali", $options: "i" },
    _id: { $ne: "current-user" },
    isVerified: true,
  });
  assert.equal(normal.captured.select, "name profilePicture");
  assert.equal(normal.captured.limit, 10);
  assert.equal(normal.res.body.results, 1);

  const malicious = await runSearch({
    query: { name: ".*" },
    validatedQuery: { name: ".*" },
  });

  assert.equal(malicious.captured.filter.name.$regex, "\\.\\*");
  assert.equal(malicious.captured.filter.name.$options, "i");

  const escaped = new RegExp(
    malicious.captured.filter.name.$regex,
    malicious.captured.filter.name.$options
  );

  assert.equal(escaped.test("Alice"), false);
  assert.equal(escaped.test(".*"), true);
});

test("searchUsers returns a 400 instead of falling back to raw req.query.name", async () => {
  const originalFind = User.find;

  User.find = () => {
    throw new Error("User.find should not be called without a validated name");
  };

  try {
    const res = createResponse();
    let nextError;

    await searchUsers(
      { query: { name: "Alice" }, user: { id: "current-user" } },
      res,
      (error) => {
        nextError = error;
      }
    );

    assert.ok(nextError);
    assert.equal(nextError.statusCode, 400);
    assert.equal(nextError.message, "Search name is required");
  } finally {
    User.find = originalFind;
  }
});
