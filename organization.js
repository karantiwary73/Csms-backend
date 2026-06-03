const mongoose = require("mongoose");

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      street: {
        type: String,
        trim: true,
      },
      city: {
        type: String,
        trim: true,
      },
      state: {
        type: String,
        trim: true,
      },
      zipCode: {
        type: String,
        trim: true,
      },
      country: {
        type: String,
        trim: true,
      },
    },
    contactInfo: {
      phone: {
        type: String,
        trim: true,
      },
      email: {
        type: String,
        trim: true,
        lowercase: true,
      },
      website: {
        type: String,
        trim: true,
      },
    },
    geoLocation: {
      latitude: {
        type: Number,
      },
      longitude: {
        type: Number,
      },
    },
    smtpConfig: {
      host: {
        type: String,
        required: true,
        trim: true,
      },
      port: {
        type: Number,
        required: true,
      },
      secure: {
        type: Boolean,
        default: true,
      },
      auth: {
        user: {
          type: String,
          required: true,
          trim: true,
        },
        pass: {
          type: String,
          required: true,
        },
      },
      from: {
        type: String,
        trim: true,
      },
    },
    systemSettings: {
      general: {
        systemName: {
          type: String,
          default: 'CSMS',
        },
        timezone: {
          type: String,
          default: 'UTC',
        },
        dateFormat: {
          type: String,
          default: 'YYYY-MM-DD',
        },
        language: {
          type: String,
          default: 'en',
          enum: ['en', 'hi', 'es', 'fr'],
        },
        idPrefix: {
          type: String,
          trim: true,
        },
      },
      security: {
        sessionTimeout: {
          type: Number,
          default: 30,
        },
        passwordMinLength: {
          type: Number,
          default: 8,
        },
        requireSpecialChars: {
          type: Boolean,
          default: true,
        },
        maxLoginAttempts: {
          type: Number,
          default: 5,
        },
        lockoutDuration: {
          type: Number,
          default: 15,
        },
      },
      notifications: {
        emailNotifications: {
          type: Boolean,
          default: true,
        },
        systemAlerts: {
          type: Boolean,
          default: true,
        },
        userRegistration: {
          type: Boolean,
          default: true,
        },
        passwordReset: {
          type: Boolean,
          default: true,
        },
      },
      audit: {
        logLevel: {
          type: String,
          default: 'INFO',
        },
        retentionDays: {
          type: Number,
          default: 90,
        },
        enableActivityLog: {
          type: Boolean,
          default: true,
        },
        logFailedLogins: {
          type: Boolean,
          default: true,
        },
      },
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
    // Daily report email recipients
    reportEmails: {
      type: [String],
      default: []
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Organization", organizationSchema);
