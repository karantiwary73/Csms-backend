/**
 * System Settings Service
 * Manages system-wide configuration and settings
 * Provides centralized access to settings for other services
 */

const Organization = require('./organization');

class SystemSettingsService {
  constructor() {
    this.cachedSettings = null;
    this.cacheExpiry = null;
    this.CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
  }

  /**
   * Get all system settings with caching
   * @returns {Promise<Object>} System settings object
   */
  async getSettings() {
    // Return cached settings if still valid
    if (this.cachedSettings && this.cacheExpiry && Date.now() < this.cacheExpiry) {
      return this.cachedSettings;
    }

    try {
      const organization = await Organization.findOne();
      if (!organization || !organization.systemSettings) {
        return this.getDefaultSettings();
      }

      this.cachedSettings = organization.systemSettings;
      this.cacheExpiry = Date.now() + this.CACHE_DURATION;
      return this.cachedSettings;
    } catch (err) {
      console.error('Error fetching system settings:', err);
      return this.getDefaultSettings();
    }
  }

  /**
   * Get a specific setting category
   * @param {string} category - Setting category (general, security, notifications, audit)
   * @returns {Promise<Object>} Settings for the category
   */
  async getSettingCategory(category) {
    const settings = await this.getSettings();
    return settings[category] || {};
  }

  /**
   * Get a specific setting value
   * @param {string} category - Setting category
   * @param {string} key - Setting key
   * @returns {Promise<*>} Setting value
   */
  async getSetting(category, key) {
    const categorySettings = await this.getSettingCategory(category);
    return categorySettings[key];
  }

  /**
   * Update system settings
   * @param {string} category - Setting category
   * @param {Object} updates - Settings to update
   * @returns {Promise<Object>} Updated settings
   */
  async updateSettings(category, updates) {
    try {
      const organization = await Organization.findOne();
      if (!organization) {
        throw new Error('Organization not found');
      }

      if (!organization.systemSettings) {
        organization.systemSettings = this.getDefaultSettings();
      }

      organization.systemSettings[category] = {
        ...organization.systemSettings[category],
        ...updates
      };

      await organization.save();

      // Invalidate cache
      this.cachedSettings = null;
      this.cacheExpiry = null;

      return organization.systemSettings;
    } catch (err) {
      console.error('Error updating system settings:', err);
      throw err;
    }
  }

  /**
   * Get default settings
   * @returns {Object} Default settings object
   */
  getDefaultSettings() {
    return {
      general: {
        systemName: 'CSMS',
        timezone: 'UTC',
        dateFormat: 'YYYY-MM-DD',
        language: 'en'
      },
      security: {
        sessionTimeout: 30,
        passwordMinLength: 8,
        requireSpecialChars: true,
        maxLoginAttempts: 5,
        lockoutDuration: 15
      },
      notifications: {
        emailNotifications: true,
        systemAlerts: true,
        userRegistration: true,
        passwordReset: true
      },
      audit: {
        logLevel: 'INFO',
        retentionDays: 90,
        enableActivityLog: true,
        logFailedLogins: true
      }
    };
  }

  /**
   * Invalidate cache (call after updates)
   */
  invalidateCache() {
    this.cachedSettings = null;
    this.cacheExpiry = null;
  }
}

module.exports = new SystemSettingsService();
