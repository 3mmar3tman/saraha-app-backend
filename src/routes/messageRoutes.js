const router = require("express").Router();

const {
  sendMessage,
  getMyMessages,
  markMessageAsRead,
  getSentMessages,
  getUnreadMessagesCount,
  deleteMessage
} = require("../controllers/message.controller");
const authMiddleware = require("../middlewares/auth.middleware");

router.post("/",authMiddleware, sendMessage);

router.get(
  "/my-messages",
  authMiddleware,
  getMyMessages
);

router.patch(
  "/:messageId/read",
  authMiddleware,
  markMessageAsRead
);

router.get(
  "/sent-messages",
  authMiddleware,
  getSentMessages
);

router.get(
  "/unread-count",
  authMiddleware,
  getUnreadMessagesCount
);

router.delete(
  "/:messageId",
  authMiddleware,
  deleteMessage
);

module.exports = router;