/**
 * Verification script for seeded data
 * 
 * Verifies that the seed script created the correct data structure
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./user');
const Organization = require('./organization');
const { verifyPassword } = require('./passwordHasher');

async function verifySeededData() {
  try {
    console.log('🔍 Verifying seeded data...\n');

    // Connect to database
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✓ Connected to MongoDB');

    // Verify admin user
    console.log('\n👤 Verifying admin user...');
    const adminUser = await User.findOne({ email: 'admin@example.com' });
    if (!adminUser) {
      throw new Error('Admin user not found');
    }
    
    console.log('✓ Admin user exists');
    console.log(`  Username: ${adminUser.username}`);
    console.log(`  Email: ${adminUser.email}`);
    console.log(`  Role: ${adminUser.role}`);
    console.log(`  Status: ${adminUser.status}`);
    console.log(`  IsActive: ${adminUser.isActive}`);

    // Verify password
    const passwordValid = await verifyPassword('Admin123!', adminUser.password);
    if (!passwordValid) {
      throw new Error('Admin password verification failed');
    }
    console.log('✓ Admin password is correctly hashed');

    // Verify organization
    console.log('\n🏢 Verifying organization...');
    const organization = await Organization.findOne({ name: 'Default Organization' });
    if (!organization) {
      throw new Error('Default organization not found');
    }
    
    console.log('✓ Organization exists');
    console.log(`  Name: ${organization.name}`);
    console.log(`  Email: ${organization.contactInfo.email}`);
    console.log(`  SMTP Host: ${organization.smtpConfig.host}`);
    console.log(`  SMTP Port: ${organization.smtpConfig.port}`);

    // Verify sample users
    console.log('\n👥 Verifying sample users...');
    const operatorUser = await User.findOne({ email: 'operator@example.com' });
    const workerUser = await User.findOne({ email: 'worker@example.com' });
    
    if (!operatorUser) {
      throw new Error('Operator user not found');
    }
    if (!workerUser) {
      throw new Error('Worker user not found');
    }

    console.log('✓ Operator user exists');
    console.log(`  Role: ${operatorUser.role}`);
    console.log(`  Mobile: ${operatorUser.mobile}`);
    
    console.log('✓ Worker user exists');
    console.log(`  Role: ${workerUser.role}`);
    console.log(`  Mobile: ${workerUser.mobile}`);

    // Verify audit fields
    console.log('\n📋 Verifying audit fields...');
    if (!adminUser.createdBy) {
      console.log('✓ Admin user has null createdBy (first user)');
    }
    if (operatorUser.createdBy && operatorUser.createdBy.toString() === adminUser._id.toString()) {
      console.log('✓ Operator user created by admin');
    }
    if (workerUser.createdBy && workerUser.createdBy.toString() === adminUser._id.toString()) {
      console.log('✓ Worker user created by admin');
    }
    if (organization.createdBy && organization.createdBy.toString() === adminUser._id.toString()) {
      console.log('✓ Organization created by admin');
    }

    console.log('\n✅ All seeded data verified successfully!');

  } catch (error) {
    console.error('\n❌ Verification failed:', error.message);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
}

// Run verification
if (require.main === module) {
  verifySeededData();
}

module.exports = { verifySeededData };