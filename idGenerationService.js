/**
 * ID Generation Service
 * Generates unique IDs with configurable organization prefix
 * Manages sequence counters per organization and entity type
 */

const SequenceCounter = require('./sequenceCounter');
const Organization = require('./organization');
const SystemSettingsService = require('./systemSettingsService');

class IDGenerationService {
  /**
   * Generate a unique reservation ID with organization prefix
   * Format: {ORG_PREFIX}_{SEQUENCE}
   * Example: ACME_RES_001
   * 
   * @param {string} organizationId - The organization ID
   * @returns {Promise<string>} Generated reservation ID
   */
  async generateReservationId(organizationId) {
    return this.generateId(organizationId, 'RESERVATION');
  }

  /**
   * Generate a unique agreement ID with organization prefix
   * Format: {ORG_PREFIX}_{SEQUENCE}
   * Example: ACME_AGR_001
   * 
   * @param {string} organizationId - The organization ID
   * @returns {Promise<string>} Generated agreement ID
   */
  async generateAgreementId(organizationId) {
    return this.generateId(organizationId, 'AGREEMENT');
  }

  /**
   * Generate a unique withdrawal ID
   * Format: WD_{SEQUENCE}
   * Example: WD_001
   * 
   * @param {string} organizationId - The organization ID
   * @returns {Promise<string>} Generated withdrawal ID
   */
  async generateWithdrawalId(organizationId) {
    try {
      const counter = await SequenceCounter.findOneAndUpdate(
        {
          organizationId,
          entityType: 'WITHDRAWAL',
        },
        {
          $inc: { currentSequence: 1 },
        },
        {
          returnDocument: 'after',
          upsert: true,
          setDefaultsOnInsert: true
        }
      );

      const sequence = counter.currentSequence.toString().padStart(3, '0');
      return `WD_${sequence}`;
    } catch (err) {
      throw new Error(`Failed to generate withdrawal ID: ${err.message}`);
    }
  }

  /**
   * Internal method to generate ID with configurable prefix
   * 
   * @param {string} organizationId - The organization ID
   * @param {string} entityType - The entity type (RESERVATION, AGREEMENT)
   * @returns {Promise<string>} Generated ID
   * @private
   */
  async generateId(organizationId, entityType) {
    if (!organizationId) {
      throw new Error('Organization ID is required');
    }

    if (!entityType) {
      throw new Error('Entity type is required');
    }

    // Validate entity type
    const validEntityTypes = ['RESERVATION', 'AGREEMENT'];
    if (!validEntityTypes.includes(entityType)) {
      throw new Error(`Invalid entity type: ${entityType}`);
    }

    try {
      // Get organization to verify it exists
      const organization = await Organization.findById(organizationId);
      if (!organization) {
        throw new Error(`Organization not found: ${organizationId}`);
      }

      // Get the prefix from organization settings
      const prefix = await this.getOrganizationPrefix(organizationId);

      // Get or create sequence counter for this organization and entity type
      const counter = await this.incrementSequenceCounter(organizationId, entityType);

      // Format the sequence number with leading zeros (3 digits)
      const sequenceStr = String(counter.currentSequence).padStart(3, '0');

      // Generate the ID: PREFIX_SEQUENCE
      const id = `${prefix}_${sequenceStr}`;

      return id;
    } catch (err) {
      throw new Error(`Failed to generate ${entityType} ID: ${err.message}`);
    }
  }

  /**
   * Get the organization prefix from settings
   * Defaults to organization name if not configured
   * 
   * @param {string} organizationId - The organization ID
   * @returns {Promise<string>} The organization prefix
   * @private
   */
  async getOrganizationPrefix(organizationId) {
    try {
      const organization = await Organization.findById(organizationId);
      if (!organization) {
        throw new Error(`Organization not found: ${organizationId}`);
      }

      // Check if prefix is configured in system settings
      if (
        organization.systemSettings &&
        organization.systemSettings.general &&
        organization.systemSettings.general.idPrefix
      ) {
        return organization.systemSettings.general.idPrefix;
      }

      // Default to organization name (first 4 characters, uppercase)
      const defaultPrefix = organization.name
        .substring(0, 4)
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');

      if (!defaultPrefix) {
        throw new Error('Cannot generate prefix from organization name');
      }

      return defaultPrefix;
    } catch (err) {
      throw new Error(`Failed to get organization prefix: ${err.message}`);
    }
  }

  /**
   * Increment the sequence counter for an organization and entity type
   * Creates the counter if it doesn't exist
   * 
   * @param {string} organizationId - The organization ID
   * @param {string} entityType - The entity type
   * @returns {Promise<Object>} The updated counter document
   * @private
   */
  async incrementSequenceCounter(organizationId, entityType) {
    try {
      // Use findByIdAndUpdate with upsert to atomically increment
      const counter = await SequenceCounter.findOneAndUpdate(
        {
          organizationId,
          entityType,
        },
        {
          $inc: { currentSequence: 1 },
        },
        {
          returnDocument: 'after', // Return the updated document
          upsert: true, // Create if doesn't exist
          setDefaultsOnInsert: true,
        }
      );

      return counter;
    } catch (err) {
      throw new Error(`Failed to increment sequence counter: ${err.message}`);
    }
  }

  /**
   * Get the current sequence for an organization and entity type
   * 
   * @param {string} organizationId - The organization ID
   * @param {string} entityType - The entity type
   * @returns {Promise<number>} The current sequence number
   */
  async getCurrentSequence(organizationId, entityType) {
    try {
      const counter = await SequenceCounter.findOne({
        organizationId,
        entityType,
      });

      return counter ? counter.currentSequence : 0;
    } catch (err) {
      throw new Error(`Failed to get current sequence: ${err.message}`);
    }
  }

  /**
   * Reset the sequence counter for an organization and entity type
   * Used for testing or administrative purposes
   * 
   * @param {string} organizationId - The organization ID
   * @param {string} entityType - The entity type
   * @returns {Promise<Object>} The reset counter document
   */
  async resetSequenceCounter(organizationId, entityType) {
    try {
      const counter = await SequenceCounter.findOneAndUpdate(
        {
          organizationId,
          entityType,
        },
        {
          currentSequence: 0,
        },
        {
          returnDocument: 'after',
        }
      );

      return counter;
    } catch (err) {
      throw new Error(`Failed to reset sequence counter: ${err.message}`);
    }
  }

  /**
   * Generate a simple sequential ID for entities like payments and receipts
   * Format: {ENTITY_TYPE}_{SEQUENCE}
   * Example: PAYMENT_001, RECEIPT_001
   * 
   * @param {string} entityType - The entity type (e.g., 'payment', 'receipt')
   * @returns {Promise<string>} Generated sequential ID
   */
  async generateSequentialId(entityType) {
    try {
      if (!entityType) {
        throw new Error('Entity type is required');
      }

      // Use a default organization ID for global sequential IDs
      const globalOrgId = '000000000000000000000000'; // Default ObjectId for global sequences
      const upperEntityType = entityType.toUpperCase();

      // Increment sequence counter
      const counter = await SequenceCounter.findOneAndUpdate(
        {
          organizationId: globalOrgId,
          entityType: upperEntityType,
        },
        {
          $inc: { currentSequence: 1 },
        },
        {
          returnDocument: 'after',
          upsert: true,
          setDefaultsOnInsert: true
        }
      );

      // Format: ENTITYTYPE_SEQUENCE (e.g., PAYMENT_001, RECEIPT_001)
      const sequence = counter.currentSequence.toString().padStart(3, '0');
      return `${upperEntityType}_${sequence}`;
    } catch (err) {
      throw new Error(`Failed to generate sequential ID: ${err.message}`);
    }
  }
}

module.exports = new IDGenerationService();
