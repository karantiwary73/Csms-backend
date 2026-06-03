/**
 * Seed script for Reservation Module
 * Creates sample customer and reservation records for testing
 */

const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const Customer = require("./customer");
const Reservation = require("./reservation");

const seedData = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    // Clear existing data
    await Customer.deleteMany({});
    await Reservation.deleteMany({});
    console.log("Cleared existing data");

    // Create sample customers
    const customers = await Customer.insertMany([
      {
        mobile: "9876543210",
        altMobile: "9876543211",
        email: "farmer1@example.com",
        customerName: "Rajesh Kumar",
        fatherName: "Mohan Kumar",
        reservationRate: 2500,
        reservedQuintal: 100,
        numberOfBags: 50,
        reservationFee: 5000,
        addressLine1: "Village Nagar",
        addressLine2: "Post Office",
        city: "Mandi",
        district: "Himachal Pradesh",
        state: "Himachal Pradesh",
        pinCode: "175001",
      },
      {
        mobile: "9876543212",
        altMobile: "9876543213",
        email: "farmer2@example.com",
        customerName: "Priya Singh",
        fatherName: "Vikram Singh",
        reservationRate: 2800,
        reservedQuintal: 150,
        numberOfBags: 75,
        reservationFee: 7500,
        addressLine1: "Kisan Nagar",
        addressLine2: "Gram Panchayat",
        city: "Solan",
        district: "Himachal Pradesh",
        state: "Himachal Pradesh",
        pinCode: "173211",
      },
      {
        mobile: "9876543214",
        email: "farmer3@example.com",
        customerName: "Harjeet Patel",
        fatherName: "Rajesh Patel",
        reservationRate: 2200,
        reservedQuintal: 80,
        numberOfBags: 40,
        reservationFee: 4000,
        addressLine1: "Patel Farm",
        addressLine2: "Gram Panchayat",
        city: "Bilaspur",
        district: "Himachal Pradesh",
        state: "Himachal Pradesh",
        pinCode: "171001",
      },
      {
        mobile: "9876543215",
        altMobile: "9876543216",
        email: "farmer4@example.com",
        customerName: "Suresh Sharma",
        fatherName: "Ramesh Sharma",
        reservationRate: 3000,
        reservedQuintal: 200,
        numberOfBags: 100,
        reservationFee: 10000,
        addressLine1: "Sharma Kheda",
        addressLine2: "Gram Panchayat",
        city: "Kangra",
        district: "Himachal Pradesh",
        state: "Himachal Pradesh",
        pinCode: "176001",
      },
      {
        mobile: "9876543217",
        email: "farmer5@example.com",
        customerName: "Anita Verma",
        fatherName: "Ashok Verma",
        reservationRate: 2600,
        reservedQuintal: 120,
        numberOfBags: 60,
        reservationFee: 6000,
        addressLine1: "Verma Nagar",
        addressLine2: "Post Office",
        city: "Shimla",
        district: "Himachal Pradesh",
        state: "Himachal Pradesh",
        pinCode: "171001",
      },
    ]);

    console.log(`Created ${customers.length} customers`);

    // Create sample reservations
    const reservations = await Reservation.insertMany([
      {
        reservationId: "RES2024001",
        date: new Date("2024-01-15"),
        customerId: customers[0]._id,
        expectedArrivalDate: new Date("2024-01-20"),
      },
      {
        reservationId: "RES2024002",
        date: new Date("2024-01-16"),
        customerId: customers[1]._id,
        expectedArrivalDate: new Date("2024-01-22"),
      },
      {
        reservationId: "RES2024003",
        date: new Date("2024-01-17"),
        customerId: customers[2]._id,
        expectedArrivalDate: new Date("2024-01-23"),
      },
      {
        reservationId: "RES2024004",
        date: new Date("2024-01-18"),
        customerId: customers[3]._id,
        expectedArrivalDate: new Date("2024-01-25"),
      },
      {
        reservationId: "RES2024005",
        date: new Date("2024-01-19"),
        customerId: customers[4]._id,
        expectedArrivalDate: new Date("2024-01-26"),
      },
      {
        reservationId: "RES2024006",
        date: new Date("2024-01-20"),
        customerId: customers[0]._id,
        expectedArrivalDate: new Date("2024-01-27"),
      },
      {
        reservationId: "RES2024007",
        date: new Date("2024-01-21"),
        customerId: customers[1]._id,
        expectedArrivalDate: new Date("2024-01-28"),
      },
      {
        reservationId: "RES2024008",
        date: new Date("2024-01-22"),
        customerId: customers[2]._id,
        expectedArrivalDate: new Date("2024-01-29"),
      },
    ]);

    console.log(`Created ${reservations.length} reservations`);

    console.log("Seed data created successfully!");
    process.exit(0);
  } catch (error) {
    console.error("Error seeding data:", error);
    process.exit(1);
  }
};

seedData();
