const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const connectDB = require("./db");

// Import middleware
const requestLogger = require("./requestLogger");
const errorHandler = require("./errorHandler");

// Import routes
const authRoutes = require("./authRoutes");
const userRoutes = require("./userRoutes");
const organizationRoutes = require("./organizationRoutes");
const activityLogRoutes = require("./activityLogRoutes");
const systemSettingsRoutes = require("./systemSettingsRoutes");
const testRoutes = require("./testRoutes");
const reservationRoutes = require("./reservationRoutes");
const agreementRoutes = require("./agreementRoutes");
const productRoutes = require("./productRoutes");
const rebateRoutes = require("./rebateRoutes");
const paymentRoutes = require("./paymentRoutes");
const withdrawalRoutes = require("./withdrawalRoutes");
const expenditureRoutes = require("./expenditureRoutes");
const moneyTransferRoutes = require("./moneyTransferRoutes");
const dashboardRoutes = require("./dashboardRoutes");

// Import services
const productService = require("./productService");
const reportScheduler = require("./reportScheduler");

dotenv.config();

const app = express();

// Connect database
connectDB();

// Initialize default products after database connection
setTimeout(async () => {
  try {
    await productService.initializeDefaultProducts();
  } catch (error) {
    console.error('❌ Failed to initialize default products:', error.message);
  }
}, 2000); // Wait 2 seconds for DB connection to be established

// Start daily report cron scheduler
setTimeout(() => {
  try {
    reportScheduler.scheduleDailyReports();
  } catch (error) {
    console.error('❌ Failed to start report scheduler:', error.message);
  }
}, 3000); // Wait 3 seconds after DB connection

// Global middlewares
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  process.env.FRONTEND_URL,
  'https://your-frontend-domain.vercel.app' // Replace with your actual domain
].filter(Boolean);

app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? allowedOrigins : '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Cache-Control', 'Pragma', 'Expires'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use(requestLogger);

// Health check endpoint (before other routes)
app.get('/api/health', (req, res) => {
  res.json({ 
    success: true,
    status: 'OK', 
    message: 'Server is running',
    timestamp: new Date().toISOString()
  });
});

// Test rebate routes first
app.use('/api/rebates', rebateRoutes);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/organization', organizationRoutes);
app.use('/api/activity-logs', activityLogRoutes);
app.use('/api/system-settings', systemSettingsRoutes);
app.use('/api/test', testRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/agreements', agreementRoutes);
app.use('/api/products', productRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/withdrawals', withdrawalRoutes);
app.use('/api/expenditures', expenditureRoutes);
app.use('/api/money-transfers', moneyTransferRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Catch-all route for undefined endpoints
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ENDPOINT_NOT_FOUND',
      message: `Cannot ${req.method} ${req.originalUrl}`
    }
  });
});

// Global error handling middleware (must be last)
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
