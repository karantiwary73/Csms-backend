const mongoose = require("mongoose");

const customerSchema = new mongoose.Schema(
  {
    mobile: {
      type: String,
      required: true,
      validate: {
        validator: function (v) {
          return /^\d{10}$/.test(v);
        },
        message: "Mobile number must be exactly 10 digits",
      },
    },
    altMobile: {
      type: String,
      default: null,
      validate: {
        validator: function (v) {
          return v === null || v === "" || /^\d{10}$/.test(v);
        },
        message: "Alternate mobile number must be exactly 10 digits or empty",
      },
    },
    email: {
      type: String,
      default: null,
      maxlength: 100,
      validate: {
        validator: function (v) {
          return v === null || v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        },
        message: "Email address is not in valid format",
      },
    },
    customerName: {
      type: String,
      required: true,
      maxlength: 100,
      trim: true,
    },
    fatherName: {
      type: String,
      default: null,
      maxlength: 100,
      trim: true,
    },
    reservationRate: {
      type: Number,
      required: true,
      validate: {
        validator: function (v) {
          return v > 0;
        },
        message: "Reservation rate must be a positive number",
      },
    },
    reservedQuintal: {
      type: Number,
      required: true,
      validate: {
        validator: function (v) {
          return v > 0;
        },
        message: "Reserved quintal must be a positive number",
      },
    },
    numberOfBags: {
      type: Number,
      required: true,
      validate: {
        validator: function (v) {
          return Number.isInteger(v) && v > 0;
        },
        message: "Number of bags must be a positive integer",
      },
    },
    reservationFee: {
      type: Number,
      required: true,
      validate: {
        validator: function (v) {
          return v >= 0;
        },
        message: "Reservation fee must be a non-negative number",
      },
    },
    addressLine1: {
      type: String,
      default: null,
      maxlength: 150,
      trim: true,
    },
    addressLine2: {
      type: String,
      default: null,
      maxlength: 150,
      trim: true,
    },
    city: {
      type: String,
      default: null,
      maxlength: 100,
      trim: true,
    },
    district: {
      type: String,
      default: null,
      maxlength: 100,
      trim: true,
    },
    state: {
      type: String,
      default: null,
      maxlength: 50,
      trim: true,
    },
    pinCode: {
      type: String,
      default: null,
      validate: {
        validator: function (v) {
          return v === null || v === "" || /^\d{6}$/.test(v);
        },
        message: "PIN code must be exactly 6 digits or empty",
      },
    },
  },
  { timestamps: true }
);

// Indexes for performance
customerSchema.index({ mobile: 1 });
customerSchema.index({ email: 1 });
customerSchema.index({ customerName: 1 });
customerSchema.index({ district: 1 });
customerSchema.index({ customerName: 1, district: 1 });

module.exports = mongoose.model("Customer", customerSchema);
