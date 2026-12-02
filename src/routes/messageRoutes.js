
const router = require("express").Router();

const {
  sendMessage,
  getMyMessages,
  markMessageAsRead,
  getSentMessages,
  getUnreadMessagesCount,
  getMessageActivity,
  deleteMessage,
} = require("../controllers/message.controller");

const authMiddleware = require("../middlewares/auth.middleware");

// Send message
router.post("/", authMiddleware, sendMessage);

// Get received messages
router.get("/my-messages", authMiddleware, getMyMessages);

// Get sent messages
router.get("/sent-messages", authMiddleware, getSentMessages);

// Get unread messages count
router.get("/unread-count", authMiddleware, getUnreadMessagesCount);

// Get message activity for the last 7 days
router.get("/activity", authMiddleware, getMessageActivity);

// Mark message as read
router.patch("/:messageId/read", authMiddleware, markMessageAsRead);

// Delete message
router.delete("/:messageId", authMiddleware, deleteMessage);

module.exports = router;
