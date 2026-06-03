const mongoose = require("mongoose");
const crypto = require("crypto");

const activityLogSchema = new mongoose.Schema(
  {
    activityId: {
      type: String,
      unique: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    table: {
      type: String,
      required: true,
      trim: true,
    },
    activityType: {
      type: String,
      enum: ["CREATE", "UPDATE", "DELETE"],
      required: true,
    },
    itemId: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true,
    },
    // Audit fields
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

// Indexes for performance
activityLogSchema.index({ user: 1 });
activityLogSchema.index({ table: 1 });
activityLogSchema.index({ activityType: 1 });
activityLogSchema.index({ timestamp: -1 }); // Descending for recent-first queries

// Pre-save hook to generate unique activityId
activityLogSchema.pre("validate", function () {
  if (!this.activityId) {
    // Generate unique activityId using timestamp + random bytes
    const timestamp = Date.now().toString(36);
    const randomBytes = crypto.randomBytes(6).toString("hex");
    this.activityId = `ACT-${timestamp}-${randomBytes}`;
  }
});

module.exports = mongoose.model("ActivityLog", activityLogSchema);
