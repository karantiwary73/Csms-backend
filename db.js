const mongoose = require("mongoose");

const connectDB = async () => {
  const uri = process.env.MONGO_URI;

  if (!uri) {
    console.error("❌ MONGO_URI is missing!");
    return;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000
    });
    console.log("✅ MongoDB connected");
  } catch (error) {
    console.error("⚠️ MongoDB connection warning:", error.message);
    // IMPORTANT: DO NOT crash the app
  }
};

module.exports = connectDB;

