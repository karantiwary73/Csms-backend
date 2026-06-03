/**
 * Organization Service
 * Handles organization profile management including CRUD operations and SMTP configuration
 * 
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7
 */

const Organization = require('./organization');
const activityLogger = require('./activityLogger');

class OrganizationService {
  /**
   * Create a new organization profile
   * 
   * @param {Object} orgData - Organization data
   * @param {string} orgData.name - Organization name (required)
   * @param {Object} [orgData.address] - Address information
   * @param {Object} [orgData.contactInfo] - Contact information
   * @param {Object} [orgData.geoLocation] - Geo-location coordinates
   * @param {Object} orgData.smtpConfig - SMTP configuration (required)
   * @param {string|ObjectId} createdBy - User ID who is creating the organization
   * @returns {Promise<Object>} Created organization object
   * 
   * Validates: Requirements 6.1, 6.2, 6.3, 6.4
   */
  async createOrganization(orgData, createdBy) {
    if (!orgData || !orgData.name) {
      throw new Error('Organization name is required');
    }

    if (!createdBy) {
      throw new Error('createdBy is required');
    }

    // Create organization with audit fields
    const organization = new Organization({
      ...orgData,
      createdBy,
    });

    await organization.save();

    // Log the CREATE activity
    await activityLogger.logCreate(
      createdBy,
      'Organization',
      organization._id.toString(),
      `NEW ITEM ${organization._id}`
    );

    return organization;
  }

  /**
   * Get organization by ID
   * 
   * @param {string|ObjectId} orgId - Organization ID
   * @returns {Promise<Object|null>} Organization object or null if not found
   * 
   * Validates: Requirements 6.1, 6.2, 6.3
   */
  async getOrganizationById(orgId) {
    if (!orgId) {
      throw new Error('Organization ID is required');
    }

    try {
      const organization = await Organization.findById(orgId)
        .populate('createdBy', 'username email name')
        .populate('updatedBy', 'username email name')
        .lean();

      return organization;
    } catch (error) {
      // If User model isn't registered, just return without population
      if (error.name === 'MissingSchemaError') {
        const organization = await Organization.findById(orgId).lean();
        return organization;
      }
      throw error;
    }
  }

  /**
   * Get the first organization (for single-tenant setup)
   * 
   * @returns {Promise<Object|null>} First organization object or null if none exists
   * 
   * Validates: Requirements 6.1, 6.2, 6.3
   */
  async getFirstOrganization() {
    try {
      const organization = await Organization.findOne()
        .populate('createdBy', 'username email name')
        .populate('updatedBy', 'username email name')
        .lean();

      return organization;
    } catch (error) {
      // If User model isn't registered, just return without population
      if (error.name === 'MissingSchemaError') {
        const organization = await Organization.findOne().lean();
        return organization;
      }
      throw error;
    }
  }

  /**
   * Update organization profile
   * 
   * @param {string|ObjectId} orgId - Organization ID
   * @param {Object} updateData - Fields to update
   * @param {string|ObjectId} updatedBy - User ID who is updating the organization
   * @returns {Promise<Object>} Updated organization object
   * 
   * Validates: Requirements 6.1, 6.2, 6.3, 6.5, 6.6
   */
  async updateOrganization(orgId, updateData, updatedBy) {
    if (!orgId) {
      throw new Error('Organization ID is required');
    }

    if (!updatedBy) {
      throw new Error('updatedBy is required');
    }

    if (!updateData || Object.keys(updateData).length === 0) {
      throw new Error('Update data is required');
    }

    // Get the existing organization to track changes
    const existingOrg = await Organization.findById(orgId);
    if (!existingOrg) {
      throw new Error('Organization not found');
    }

    // Track what fields are being changed
    const changes = {};
    const allowedFields = ['name', 'address', 'contactInfo', 'geoLocation', 'smtpConfig'];
    
    for (const field of allowedFields) {
      if (updateData[field] !== undefined) {
        changes[field] = {
          old: existingOrg[field],
          new: updateData[field]
        };
      }
    }

    // Update the organization with audit fields
    let updatedOrg;
    try {
      updatedOrg = await Organization.findByIdAndUpdate(
        orgId,
        {
          ...updateData,
          updatedBy,
        },
        { returnDocument: 'after', runValidators: true }
      )
        .populate('createdBy', 'username email name')
        .populate('updatedBy', 'username email name');
    } catch (error) {
      // If User model isn't registered, update without population
      if (error.name === 'MissingSchemaError') {
        updatedOrg = await Organization.findByIdAndUpdate(
          orgId,
          {
            ...updateData,
            updatedBy,
          },
          { returnDocument: 'after', runValidators: true }
        );
      } else {
        throw error;
      }
    }

    if (!updatedOrg) {
      throw new Error('Organization not found');
    }

    // Log the UPDATE activity with changes
    const changedFields = Object.keys(changes);
    const description = changedFields.length > 0
      ? `Updated ${changedFields.join(', ')} for item ${orgId}`
      : `Updated item ${orgId}`;

    await activityLogger.logUpdate(
      updatedBy,
      'Organization',
      orgId.toString(),
      changes,
      description
    );

    return updatedOrg;
  }

  /**
   * Get SMTP configuration for email sending
   * 
   * @param {string|ObjectId} orgId - Organization ID
   * @returns {Promise<Object>} SMTP configuration object
   * 
   * Validates: Requirements 6.3, 6.7
   */
  async getSMTPConfig(orgId) {
    if (!orgId) {
      throw new Error('Organization ID is required');
    }

    const organization = await Organization.findById(orgId).select('smtpConfig').lean();

    if (!organization) {
      throw new Error('Organization not found');
    }

    if (!organization.smtpConfig) {
      throw new Error('SMTP configuration not found for this organization');
    }

    return organization.smtpConfig;
  }

  /**
   * Get the first organization (for systems with single organization)
   * 
   * @returns {Promise<Object|null>} Organization object or null if not found
   */
  async getFirstOrganization() {
    const organization = await Organization.findOne()
      .populate('createdBy', 'username email name')
      .populate('updatedBy', 'username email name')
      .lean();

    return organization;
  }

  /**
   * Get all organizations with pagination
   * 
   * @param {Object} pagination - Pagination options
   * @param {number} [pagination.page=1] - Page number
   * @param {number} [pagination.limit=10] - Items per page
   * @returns {Promise<Object>} Object containing organizations array and pagination metadata
   */
  async getAllOrganizations(pagination = {}) {
    const page = Math.max(1, parseInt(pagination.page) || 1);
    const limitValue = parseInt(pagination.limit);
    const limit = Math.min(100, Math.max(1, isNaN(limitValue) ? 10 : limitValue));
    const skip = (page - 1) * limit;

    const [organizations, total] = await Promise.all([
      Organization.find()
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('createdBy', 'username email name')
        .populate('updatedBy', 'username email name')
        .lean(),
      Organization.countDocuments()
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      organizations,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    };
  }
}

// Export singleton instance
module.exports = new OrganizationService();
