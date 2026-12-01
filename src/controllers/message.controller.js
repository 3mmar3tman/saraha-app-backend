const Message = require("../models/message.model");
const User = require("../models/user.model");
const AppError = require("../utils/AppError");

const sendMessage = async (req, res, next) => {
  try {
    const { receiverId, content } = req.body;

    // 1. Validate content
    if (!content || !content.trim()) {
      throw new AppError("Message is required", 400);
    }

    // 2. Check receiver
    const receiver = await User.findById(receiverId);

    if (!receiver) {
      throw new AppError("User not found", 404);
    }

    // 3. Create message
    const message = await Message.create({
      sender: req.user?.id || null,
      receiver: receiverId,
      content,
    });

    // 4. Response
    res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: message,
    });
  } catch (error) {
    next(error);
  }
};
const getMyMessages = async (req, res, next) => {
  try {
    // 1. Get pagination values
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    // 2. Calculate skip
    const skip = (page - 1) * limit;

    // 3. Get total messages
    const totalMessages = await Message.countDocuments({
      receiver: req.user.id,
    });

    // 4. Get messages with pagination
    const messages = await Message.find({
      receiver: req.user.id,
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("sender", "name email");

    // 5. Calculate total pages
    const totalPages = Math.ceil(totalMessages / limit);

    // 6. Send response
    res.status(200).json({
      success: true,
      pagination: {
        currentPage: page,
        limit,
        totalMessages,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      results: messages.length,
      data: messages,
    });
  } catch (error) {
    next(error);
  }
};

const markMessageAsRead = async (req, res, next) => {
  try {
    const { messageId } = req.params;

    const message = await Message.findOne({
      _id: messageId,
      receiver: req.user.id,
    });

    if (!message) {
      throw new AppError("Message not found", 404);
    }

    message.isRead = true;
    await message.save();

    res.status(200).json({
      success: true,
      message: "Message marked as read",
      data: message,
    });
  } catch (error) {
    next(error);
  }
};
const getSentMessages = async (req, res, next) => {
  try {
    console.log("Logged in user ID:", req.user._id);
    console.log("Logged in user:", req.user.name);
    // 1. Get pagination values
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    // 2. Calculate skip
    const skip = (page - 1) * limit;

    // 3. Count total sent messages
    const totalMessages = await Message.countDocuments({
      sender: req.user._id,
    });

    // 4. Get sent messages with pagination
    const messages = await Message.find({
      sender: req.user._id,
    })
      .populate("receiver", "name email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // 5. Calculate total pages
    const totalPages = Math.ceil(totalMessages / limit);

    // 6. Send response
    res.status(200).json({
      success: true,
      pagination: {
        currentPage: page,
        limit,
        totalMessages,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      results: messages.length,
      data: messages,
    });
  } catch (error) {
    next(error);
  }
};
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

const deleteMessage = async (req, res, next) => {
  try {
    const { messageId } = req.params;

    const message = await Message.findOne({
      _id: messageId,
      receiver: req.user.id,
    });

    if (!message) {
      throw new AppError("Message not found", 404);
    }

    await Message.findByIdAndDelete(messageId);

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
   getSentMessages,
    markMessageAsRead ,
    getUnreadMessagesCount,
    deleteMessage,
  };