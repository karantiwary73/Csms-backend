const mongoose = require("mongoose");

const sequenceCounterSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },
    entityType: {
      type: String,
      required: true,
      enum: ["RESERVATION", "AGREEMENT"],
    },
    currentSequence: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  { timestamps: true }
);

// Compound unique index to ensure one counter per organization and entity type
sequenceCounterSchema.index({ organizationId: 1, entityType: 1 }, { unique: true });

module.exports = mongoose.model("SequenceCounter", sequenceCounterSchema);
