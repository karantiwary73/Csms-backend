const mongoose = require("mongoose");

const reservationSchema = new mongoose.Schema(
  {
    reservationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    reservationNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 10,
    },
    date: {
      type: Date,
      required: true,
      default: Date.now,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    createdBy: {
      type: String, // Store user name
      required: true,
    },
    createdOn: {
      type: Date,
      default: Date.now,
    },
    expectedArrivalDate: {
      type: Date,
      required: true,
      validate: {
        validator: function (v) {
          return v instanceof Date && !isNaN(v);
        },
        message: "Expected arrival date must be a valid date",
      },
    },
  },
  { timestamps: true }
);

// Indexes for performance
reservationSchema.index({ customerId: 1 });
reservationSchema.index({ date: 1 });
reservationSchema.index({ date: 1, district: 1 });
reservationSchema.index({ unitId: 1 });
reservationSchema.index({ unitId: 1, date: 1 });
reservationSchema.index({ createdBy: 1 });

// Compound unique index to prevent duplicate reservation numbers within the same unit
reservationSchema.index({ reservationNumber: 1, unitId: 1 }, { unique: true });

module.exports = mongoose.model("Reservation", reservationSchema);
