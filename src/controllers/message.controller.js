
const mongoose = require("mongoose");
const Message = require("../models/message.model");
const User = require("../models/user.model");
const AppError = require("../utils/AppError");

// Reusable pagination helper
const getPagination = (query) => {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 10;

  if (
    !Number.isInteger(page) ||
    !Number.isInteger(limit) ||
    page < 1 ||
    limit < 1
  ) {
    throw new AppError("Invalid pagination values", 400);
  }

  if (limit > 100) {
    throw new AppError("Limit cannot exceed 100", 400);
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

// Validate MongoDB ObjectId
const validateMessageId = (messageId) => {
  if (!mongoose.isValidObjectId(messageId)) {
    throw new AppError("Invalid message ID", 400);
  }
};

// Shape a received message so recipients never see sender identity.
const toAnonymousReceivedMessage = (message) => ({
  _id: message._id,
  content: message.content,
  isRead: message.isRead,
  createdAt: message.createdAt,
});

// Send message
const sendMessage = async (req, res, next) => {
  try {
    const { receiverId, content } = req.body;

    if (!receiverId || !mongoose.isValidObjectId(receiverId)) {
      throw new AppError("Invalid receiver ID", 400);
    }

    if (typeof content !== "string") {
      throw new AppError("Message content must be a string", 400);
    }

    const cleanContent = content.trim();

    if (!cleanContent) {
      throw new AppError("Message is required", 400);
    }

    if (cleanContent.length > 2000) {
      throw new AppError("Message cannot exceed 2000 characters", 400);
    }

    const receiver = await User.findById(receiverId).select("_id");

    if (!receiver) {
      throw new AppError("User not found", 404);
    }

    if (receiver._id.equals(req.user._id)) {
      throw new AppError("You cannot send a message to yourself", 400);
    }

    const message = await Message.create({
      sender: req.user._id,
      receiver: receiver._id,
      content: cleanContent,
    });

    res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: {
        id: message._id,
        receiver: message.receiver,
        content: message.content,
        isRead: message.isRead,
        createdAt: message.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get received messages
const getMyMessages = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);

    const filter = {
      receiver: req.user._id,
    };

    const [totalMessages, messages] = await Promise.all([
      Message.countDocuments(filter),
      Message.find(filter)
        .select("_id content isRead createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    const totalPages = Math.ceil(totalMessages / limit);

    res.status(200).json({
      success: true,
      pagination: {
        currentPage: page,
        limit,
        totalMessages,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && totalPages > 0,
      },
      results: messages.length,
      data: messages.map(toAnonymousReceivedMessage),
    });
  } catch (error) {
    next(error);
  }
};

// Mark message as read
const markMessageAsRead = async (req, res, next) => {
  try {
    const { messageId } = req.params;

    validateMessageId(messageId);

    const message = await Message.findOneAndUpdate(
      {
        _id: messageId,
        receiver: req.user._id,
      },
      {
        $set: { isRead: true },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("_id content isRead createdAt");

    if (!message) {
      throw new AppError("Message not found", 404);
    }

    res.status(200).json({
      success: true,
      message: "Message marked as read",
      data: toAnonymousReceivedMessage(message),
    });
  } catch (error) {
    next(error);
  }
};

// Get sent messages
const getSentMessages = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);

    const filter = {
      sender: req.user._id,
    };

    const [totalMessages, messages] = await Promise.all([
      Message.countDocuments(filter),
      Message.find(filter)
        .select("-__v")
        .populate("receiver", "name profilePicture")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    const totalPages = Math.ceil(totalMessages / limit);

    res.status(200).json({
      success: true,
      pagination: {
        currentPage: page,
        limit,
        totalMessages,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && totalPages > 0,
      },
      results: messages.length,
      data: messages,
    });
  } catch (error) {
    next(error);
  }
};

// Get unread messages count
const getUnreadMessagesCount = async (req, res, next) => {
  try {
    const unreadCount = await Message.countDocuments({
      receiver: req.user._id,
      isRead: false,
    });

    res.status(200).json({
      success: true,
      unreadCount,
    });
  } catch (error) {
    next(error);
  }
};


// Get message activity for the last 7 days
const getMessageActivity = async (req, res, next) => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [receivedActivity, sentActivity] = await Promise.all([
      Message.aggregate([
        {
          $match: {
            receiver: req.user._id,
            createdAt: { $gte: sevenDaysAgo },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),

      Message.aggregate([
        {
          $match: {
            sender: req.user._id,
            createdAt: { $gte: sevenDaysAgo },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    res.status(200).json({
      success: true,
      data: {
        received: receivedActivity,
        sent: sentActivity,
      },
    });
  } catch (error) {
    next(error);
  }
};


// Delete received message
const deleteMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;

    validateMessageId(messageId);

    const deletedMessage = await Message.findOneAndDelete({
      _id: messageId,
      receiver: req.user._id,
    });

    if (!deletedMessage) {
      throw new AppError("Message not found", 404);
    }

    res.status(200).json({
      success: true,
      message: "Message deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendMessage,
  getMyMessages,
  toAnonymousReceivedMessage,
  getSentMessages,
  markMessageAsRead,
  getUnreadMessagesCount,
  getMessageActivity,
  deleteMessage,
};
