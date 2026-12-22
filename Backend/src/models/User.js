import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-zA-Z0-9_]+$/,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    recoveryKeyHash: {
      type: String,
      required: true,
    },
    avatarUrl: {
      type: String,
      default: '',
    },
    bio: {
      type: String,
      default: 'Hey there! I am using the chat app.',
      maxlength: 160,
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    lastSeen: {
      type: Date,
      default: Date.now,
    },
    theme: {
      type: String,
      enum: ['dark', 'light', 'system'],
      default: 'dark',
    },
    settings: {
      allowDirectMessages: {
        type: Boolean,
        default: true,
      },
      readReceiptsEnabled: {
        type: Boolean,
        default: true,
      },
      // Privacy Settings
      lastSeenVisibility: {
        type: String,
        enum: ['everyone', 'contacts', 'nobody'],
        default: 'everyone',
      },
      onlineStatusVisibility: {
        type: String,
        enum: ['everyone', 'nobody'],
        default: 'everyone',
      },
      avatarVisibility: {
        type: String,
        enum: ['everyone', 'contacts', 'nobody'],
        default: 'everyone',
      },
      // Media Quality & Upload Settings
      mediaUploadQuality: {
        type: String,
        enum: ['compressed', 'original'],
        default: 'compressed', // Auto-reduce MB size by default, or preserve original MB/quality
      },
      autoDownloadMedia: {
        type: Boolean,
        default: true,
      },
    },
    blockedUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    isSuspended: {
      type: Boolean,
      default: false,
    },
    isTwoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    totpSecret: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

UserSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.recoveryKeyHash;
  delete obj.totpSecret;
  return obj;
};

export const User = mongoose.model('User', UserSchema);
