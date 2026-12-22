import mongoose from 'mongoose';

const MessageReceiptSchema = new mongoose.Schema(
  {
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['sent', 'delivered', 'read'],
      default: 'sent',
      required: true,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

MessageReceiptSchema.index({ messageId: 1, userId: 1 }, { unique: true });
MessageReceiptSchema.index({ userId: 1, status: 1 });
MessageReceiptSchema.index({ conversationId: 1, userId: 1, status: 1 });

export const MessageReceipt = mongoose.model('MessageReceipt', MessageReceiptSchema);
