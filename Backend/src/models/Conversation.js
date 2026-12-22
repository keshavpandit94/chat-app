import mongoose from 'mongoose';

const ConversationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['direct', 'group'],
      required: true,
      default: 'direct',
    },
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    groupMeta: {
      name: { type: String, trim: true, maxlength: 60 },
      description: { type: String, trim: true, maxlength: 300, default: '' },
      avatarUrl: { type: String, default: '' },
      creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      moderators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      inviteCode: { type: String, sparse: true, unique: true },
      inviteExpiresAt: { type: Date },
      permissions: {
        membersCanSendMessages: { type: Boolean, default: true },
        membersCanAddOthers: { type: Boolean, default: true },
        membersCanEditGroupInfo: { type: Boolean, default: false },
      },
    },
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    pinnedMessageIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Message',
      },
    ],
    archivedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    mutedBy: [
      {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        until: { type: Date, default: null }, // null means indefinite
      },
    ],
    deletedFor: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Indexes
ConversationSchema.index({ participants: 1 });

export const Conversation = mongoose.model('Conversation', ConversationSchema);
