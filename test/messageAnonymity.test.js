const test = require("node:test");
const assert = require("node:assert/strict");

const Message = require("../src/models/message.model");
const {
  getMyMessages,
  getSentMessages,
  markMessageAsRead,
  toAnonymousReceivedMessage,
} = require("../src/controllers/message.controller");

const ANONYMOUS_KEYS = ["_id", "content", "isRead", "createdAt"].sort();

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

const createFindChain = (result, captured) => ({
  select(value) {
    captured.select = value;
    return this;
  },
  populate(...args) {
    captured.populate = args;
    return this;
  },
  sort(value) {
    captured.sort = value;
    return this;
  },
  skip(value) {
    captured.skip = value;
    return this;
  },
  limit(value) {
    captured.limit = value;
    return Promise.resolve(result);
  },
});

const createUpdateChain = (result, captured) => ({
  select(value) {
    captured.select = value;
    return Promise.resolve(result);
  },
});

// Simulates a full document (including identity fields). The controller must
// strip these even if a query layer returns more than the requested projection.
const createMessageDocument = () => ({
  _id: "message-1",
  content: "Hello there",
  isRead: false,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
  sender: {
    _id: "sender-1",
    name: "Secret Sender",
    profilePicture: "https://example.com/sender.png",
  },
  receiver: {
    _id: "receiver-1",
    name: "Recipient",
    profilePicture: "https://example.com/receiver.png",
  },
  __v: 0,
});

const assertAnonymousShape = (message) => {
  assert.deepEqual(Object.keys(message).sort(), ANONYMOUS_KEYS);

  for (const field of ["sender", "receiver", "updatedAt", "__v"]) {
    assert.equal(
      field in message,
      false,
      `Anonymous response must not include "${field}"`
    );
  }
};

test("toAnonymousReceivedMessage returns only _id, content, isRead, and createdAt", () => {
  const serialized = toAnonymousReceivedMessage(createMessageDocument());

  assertAnonymousShape(serialized);
  assert.deepEqual(serialized, {
    _id: "message-1",
    content: "Hello there",
    isRead: false,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
});

test("getMyMessages returns anonymous items and never populates the sender", async () => {
  const documents = [
    createMessageDocument(),
    {
      ...createMessageDocument(),
      _id: "message-2",
      content: "Second message",
      isRead: true,
    },
  ];
  const captured = {};

  const originalCountDocuments = Message.countDocuments;
  const originalFind = Message.find;

  Message.countDocuments = (filter) => {
    captured.countFilter = filter;
    return Promise.resolve(documents.length);
  };

  Message.find = (filter) => {
    captured.findFilter = filter;
    return createFindChain(documents, captured);
  };

  try {
    const res = createResponse();
    let nextError;

    await getMyMessages(
      {
        query: { page: "1", limit: "10" },
        user: { _id: "user-1" },
      },
      res,
      (error) => {
        nextError = error;
      }
    );

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.results, 2);
    assert.equal(res.body.pagination.totalMessages, 2);
    assert.equal(res.body.data.length, 2);

    for (const message of res.body.data) {
      assertAnonymousShape(message);
    }

    assert.deepEqual(captured.findFilter, { receiver: "user-1" });
    assert.deepEqual(captured.countFilter, { receiver: "user-1" });
    assert.equal(captured.select, "_id content isRead createdAt");
    assert.equal(captured.populate, undefined);
    assert.deepEqual(captured.sort, { createdAt: -1, _id: -1 });
    assert.equal(captured.skip, 0);
    assert.equal(captured.limit, 10);
    assert.equal(JSON.stringify(res.body).includes("Secret Sender"), false);
  } finally {
    Message.countDocuments = originalCountDocuments;
    Message.find = originalFind;
  }
});

test("markMessageAsRead returns an anonymous item for the caller's own message", async () => {
  const messageId = "507f1f77bcf86cd799439011";
  const document = {
    ...createMessageDocument(),
    isRead: true,
  };
  const captured = {};
  const originalFindOneAndUpdate = Message.findOneAndUpdate;

  Message.findOneAndUpdate = (filter, update, options) => {
    captured.filter = filter;
    captured.update = update;
    captured.options = options;
    return createUpdateChain(document, captured);
  };

  try {
    const res = createResponse();
    let nextError;

    await markMessageAsRead(
      {
        params: { messageId },
        user: { _id: "user-1" },
      },
      res,
      (error) => {
        nextError = error;
      }
    );

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.message, "Message marked as read");
    assertAnonymousShape(res.body.data);
    assert.equal(res.body.data.isRead, true);

    assert.deepEqual(captured.filter, {
      _id: messageId,
      receiver: "user-1",
    });
    assert.deepEqual(captured.update, { $set: { isRead: true } });
    assert.deepEqual(captured.options, { new: true, runValidators: true });
    assert.equal(captured.select, "_id content isRead createdAt");
  } finally {
    Message.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("getSentMessages still returns receiver details for the sender's own messages", async () => {
  const receiver = {
    _id: "receiver-1",
    name: "Jane Doe",
    profilePicture: "https://example.com/jane.png",
  };
  const documents = [
    {
      _id: "message-1",
      sender: "user-1",
      receiver,
      content: "Hi Jane",
      isRead: true,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
      __v: 0,
    },
  ];
  const captured = {};

  const originalCountDocuments = Message.countDocuments;
  const originalFind = Message.find;

  Message.countDocuments = (filter) => {
    captured.countFilter = filter;
    return Promise.resolve(documents.length);
  };

  Message.find = (filter) => {
    captured.findFilter = filter;
    return createFindChain(documents, captured);
  };

  try {
    const res = createResponse();
    let nextError;

    await getSentMessages(
      {
        query: { page: "1", limit: "10" },
        user: { _id: "user-1" },
      },
      res,
      (error) => {
        nextError = error;
      }
    );

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.length, 1);

    assert.deepEqual(res.body.data[0].receiver, receiver);
    assert.equal(res.body.data[0].sender, "user-1");
    assert.equal(res.body.data[0].content, "Hi Jane");

    assert.deepEqual(captured.findFilter, { sender: "user-1" });
    assert.deepEqual(captured.countFilter, { sender: "user-1" });
    assert.equal(captured.select, "-__v");
    assert.deepEqual(captured.populate, [
      "receiver",
      "name profilePicture",
    ]);
    assert.deepEqual(captured.sort, { createdAt: -1, _id: -1 });
    assert.equal(captured.skip, 0);
    assert.equal(captured.limit, 10);
  } finally {
    Message.countDocuments = originalCountDocuments;
    Message.find = originalFind;
  }
});
