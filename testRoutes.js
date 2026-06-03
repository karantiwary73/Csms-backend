/**
 * Test Routes for debugging
 */

const express = require('express');
const router = express.Router();
const Organization = require('./organization');
const EmailService = require('./emailService');
const authenticateToken = require('./authenticateToken');

/**
 * GET /api/test/smtp
 * Test SMTP configuration
 */
router.get('/smtp', authenticateToken, async (req, res) => {
  try {
    console.log('🔍 Testing SMTP Configuration...');
    
    // Check if organization exists
    const organization = await Organization.findOne();
    
    if (!organization) {
      return res.json({
        success: false,
        error: 'No organization found in database',
        suggestion: 'Please run the seed script or create an organization first'
      });
    }

    console.log('📧 Organization found:', organization.name);
    console.log('🔧 SMTP Config:', JSON.stringify(organization.smtpConfig, null, 2));

    // Test email service configuration
    const emailService = new EmailService();
    
    try {
      await emailService.configureSMTP();
      const testResult = await emailService.testConnection();
      
      return res.json({
        success: true,
        organization: organization.name,
        smtpConfigExists: !!organization.smtpConfig,
        smtpHost: organization.smtpConfig?.host,
        smtpPort: organization.smtpConfig?.port,
        smtpUser: organization.smtpConfig?.auth?.user,
        connectionTest: testResult
      });
    } catch (emailError) {
      return res.json({
        success: false,
        organization: organization.name,
        smtpConfigExists: !!organization.smtpConfig,
        error: emailError.message,
        smtpConfig: organization.smtpConfig
      });
    }

  } catch (error) {
    console.error('Test SMTP error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/test/send-email
 * Test sending an email
 */
router.post('/send-email', authenticateToken, async (req, res) => {
  try {
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Email address is required'
      });
    }

    const emailService = new EmailService();
    
    // Try to send a test email
    const result = await emailService.sendPasswordResetEmail(
      email,
      'TEST-TOKEN-123',
      'http://localhost:3000/reset-password?token=TEST-TOKEN-123'
    );

    res.json({
      success: result.success,
      messageId: result.messageId,
      devMode: result.devMode,
      error: result.error
    });

  } catch (error) {
    console.error('Test send email error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;