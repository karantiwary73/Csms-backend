/**
 * Database Seed Script
 * 
 * Creates initial data for the authentication and management system:
 * - Default ADMIN user
 * - Default organization with SMTP config
 * - Sample data for testing
 * 
 * Requirements: 1.1, 6.1
 */

require('dotenv').config({ path: './.env' });
const mongoose = require('mongoose');
const User = require('./user');
const Organization = require('./organization');
const { hashPassword } = require('./passwordHasher');

// Default data configuration
const DEFAULT_ADMIN = {
  username: 'admin',
  name: 'System Administrator',
  email: 'admin@example.com',
  password: 'Admin123!', // Will be hashed
  role: 'ADMIN',
  status: 'active',
  isActive: true
};

const DEFAULT_ORGANIZATION = {
  name: 'Default Organization',
  address: {
    street: '123 Main Street',
    city: 'Anytown',
    state: 'State',
    zipCode: '12345',
    country: 'Country'
  },
  contactInfo: {
    phone: '+1-555-0123',
    email: 'contact@example.com',
    website: 'https://example.com'
  },
  geoLocation: {
    latitude: 40.7128,
    longitude: -74.0060
  },
  smtpConfig: {
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: {
      user: 'your-email@gmail.com',
      pass: 'your-app-password'
    },
    from: 'CSMS System <your-email@gmail.com>'
  }
};

// Sample units (only 2 units as per business requirement)
const BUSINESS_UNITS = {
  UNIT1: new mongoose.Types.ObjectId(),
  UNIT2: new mongoose.Types.ObjectId()
};

// Sample users for testing - distributed across 2 units
const SAMPLE_USERS = [
  // Unit 1 users
  {
    username: 'operator1',
    name: 'John Operator - Unit 1',
    email: 'operator1@example.com',
    password: 'Operator123!',
    role: 'OPERATOR',
    mobile: '+1-555-0124',
    unitId: BUSINESS_UNITS.UNIT1
  },
  {
    username: 'worker1',
    name: 'Jane Worker - Unit 1',
    email: 'worker1@example.com',
    password: 'Worker123!',
    role: 'WORKER',
    mobile: '+1-555-0125',
    unitId: BUSINESS_UNITS.UNIT1
  },
  // Unit 2 users
  {
    username: 'operator2',
    name: 'Mike Operator - Unit 2',
    email: 'operator2@example.com',
    password: 'Operator123!',
    role: 'OPERATOR',
    mobile: '+1-555-0126',
    unitId: BUSINESS_UNITS.UNIT2
  },
  {
    username: 'worker2',
    name: 'Sarah Worker - Unit 2',
    email: 'worker2@example.com',
    password: 'Worker123!',
    role: 'WORKER',
    mobile: '+1-555-0127',
    unitId: BUSINESS_UNITS.UNIT2
  }
];

/**
 * Connect to MongoDB database
 */
async function connectDatabase() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    console.log('✓ Connected to MongoDB');
  } catch (error) {
    console.error('✗ MongoDB connection failed:', error.message);
    process.exit(1);
  }
}

/**
 * Create default organization
 */
async function createDefaultOrganization(adminUserId) {
  try {
    // Check if organization already exists
    const existingOrg = await Organization.findOne({ name: DEFAULT_ORGANIZATION.name });
    if (existingOrg) {
      console.log('✓ Default organization already exists');
      return existingOrg;
    }

    // Create new organization with audit fields
    const orgData = {
      ...DEFAULT_ORGANIZATION,
      createdBy: adminUserId
    };

    const organization = new Organization(orgData);
    await organization.save();
    
    console.log('✓ Created default organization');
    return organization;
  } catch (error) {
    console.error('✗ Failed to create default organization:', error.message);
    throw error;
  }
}

/**
 * Create default admin user
 */
async function createDefaultAdmin() {
  try {
    // Check if admin user already exists
    const existingAdmin = await User.findOne({ email: DEFAULT_ADMIN.email });
    if (existingAdmin) {
      console.log('✓ Default admin user already exists');
      return existingAdmin;
    }

    // Hash the password
    const hashedPassword = await hashPassword(DEFAULT_ADMIN.password);

    // Create admin user
    const adminData = {
      ...DEFAULT_ADMIN,
      password: hashedPassword,
      createdBy: null // First user, no creator
    };

    const adminUser = new User(adminData);
    await adminUser.save();
    
    console.log('✓ Created default admin user');
    console.log(`  Email: ${DEFAULT_ADMIN.email}`);
    console.log(`  Password: ${DEFAULT_ADMIN.password}`);
    
    return adminUser;
  } catch (error) {
    console.error('✗ Failed to create default admin user:', error.message);
    throw error;
  }
}

/**
 * Create sample users for testing
 */
async function createSampleUsers(adminUserId, organizationId) {
  try {
    const createdUsers = [];

    for (const userData of SAMPLE_USERS) {
      // Check if user already exists
      const existingUser = await User.findOne({ email: userData.email });
      if (existingUser) {
        console.log(`✓ Sample user ${userData.email} already exists`);
        createdUsers.push(existingUser);
        continue;
      }

      // Hash the password
      const hashedPassword = await hashPassword(userData.password);

      // Create user with audit fields and organization
      const userToCreate = {
        ...userData,
        password: hashedPassword,
        createdBy: adminUserId,
        organizationId: organizationId
      };

      const user = new User(userToCreate);
      await user.save();
      
      console.log(`✓ Created sample user: ${userData.email}`);
      createdUsers.push(user);
    }

    return createdUsers;
  } catch (error) {
    console.error('✗ Failed to create sample users:', error.message);
    throw error;
  }
}

/**
 * Clear existing data (optional - for development/testing)
 */
async function clearExistingData() {
  try {
    await User.deleteMany({});
    await Organization.deleteMany({});
    console.log('✓ Cleared existing data');
  } catch (error) {
    console.error('✗ Failed to clear existing data:', error.message);
    throw error;
  }
}

/**
 * Main seed function
 */
async function seedDatabase() {
  try {
    console.log('🌱 Starting database seeding...\n');

    // Connect to database
    await connectDatabase();

    // Check if we should clear existing data
    const shouldClear = process.argv.includes('--clear');
    if (shouldClear) {
      console.log('🗑️  Clearing existing data...');
      await clearExistingData();
      console.log('');
    }

    // Create default admin user first
    console.log('👤 Creating default admin user...');
    const adminUser = await createDefaultAdmin();
    console.log('');

    // Create default organization
    console.log('🏢 Creating default organization...');
    const organization = await createDefaultOrganization(adminUser._id);
    console.log('');

    // Assign organization to admin user
    console.log('🔗 Assigning organization to admin user...');
    adminUser.organizationId = organization._id;
    await adminUser.save();
    console.log('');

    // Create sample users
    console.log('👥 Creating sample users...');
    const sampleUsers = await createSampleUsers(adminUser._id, organization._id);
    console.log('');

    // Summary
    console.log('✅ Database seeding completed successfully!');
    console.log('\n📊 Summary:');
    console.log(`   • Admin user: ${adminUser.email}`);
    console.log(`   • Organization: ${organization.name}`);
    console.log(`   • Sample users: ${sampleUsers.length}`);
    console.log(`   • Units created: ${Object.keys(BUSINESS_UNITS).length}`);
    console.log('\n🏢 Business Units:');
    Object.entries(BUSINESS_UNITS).forEach(([name, id]) => {
      const usersInUnit = sampleUsers.filter(user => user.unitId?.toString() === id.toString());
      console.log(`   • ${name}: ${usersInUnit.length} users (${id})`);
    });
    console.log('\n🔐 Default Login Credentials:');
    console.log(`   Email: ${DEFAULT_ADMIN.email}`);
    console.log(`   Password: ${DEFAULT_ADMIN.password}`);
    console.log('\n⚠️  Remember to change the default password in production!');

  } catch (error) {
    console.error('\n❌ Database seeding failed:', error.message);
    process.exit(1);
  } finally {
    // Close database connection
    await mongoose.connection.close();
    console.log('\n🔌 Database connection closed');
  }
}

// Run the seed script
if (require.main === module) {
  seedDatabase();
}

module.exports = {
  seedDatabase,
  createDefaultAdmin,
  createDefaultOrganization,
  createSampleUsers,
  clearExistingData
};