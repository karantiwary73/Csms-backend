const nodemailer = require("nodemailer");
const Organization = require("./organization");
const systemSettingsService = require("./systemSettingsService");

/**
 * EmailService handles email sending functionality using SMTP configuration
 * from the Organization model.
 */
class EmailService {
  constructor() {
    this.transporter = null;
    this.smtpConfig = null;
  }

  /**
   * Configure SMTP settings by loading configuration from Organization model
   * @param {string} organizationId - Optional organization ID. If not provided, uses first organization.
   * @returns {Promise<void>}
   * @throws {Error} If no organization found or SMTP config is missing
   */
  async configureSMTP(organizationId = null) {
    try {
      let organization;
      
      if (organizationId) {
        organization = await Organization.findById(organizationId);
      } else {
        // Get the first organization if no ID provided
        organization = await Organization.findOne();
      }

      if (!organization) {
        throw new Error("No organization found in database");
      }

      if (!organization.smtpConfig || Object.keys(organization.smtpConfig).length === 0) {
        throw new Error("SMTP configuration not found in organization profile");
      }

      const { host, port, secure, auth, from } = organization.smtpConfig;

      if (!host || !port || !auth || !auth.user || !auth.pass) {
        throw new Error("Incomplete SMTP configuration in organization profile");
      }

      this.smtpConfig = {
        host,
        port: parseInt(port, 10), // Ensure port is a number
        secure: parseInt(port, 10) === 465, // Only use SSL for port 465, port 587 uses STARTTLS
        auth: {
          user: auth.user,
          pass: auth.pass,
        },
        from: from || auth.user, // Use 'from' if provided, otherwise use auth.user
      };

      console.log('🔧 SMTP Configuration loaded:', {
        host: this.smtpConfig.host,
        port: this.smtpConfig.port,
        secure: this.smtpConfig.secure,
        user: this.smtpConfig.auth.user,
        from: this.smtpConfig.from
      });

      // Create transporter with the configuration
      this.transporter = nodemailer.createTransport({
        host: this.smtpConfig.host,
        port: this.smtpConfig.port,
        secure: this.smtpConfig.secure,
        auth: {
          user: this.smtpConfig.auth.user,
          pass: this.smtpConfig.auth.pass,
        },
        // For port 587 (TLS), we need to use tls.rejectUnauthorized: false for self-signed certs
        ...(this.smtpConfig.port === 587 && { tls: { rejectUnauthorized: false } })
      });
    } catch (error) {
      throw new Error(`Failed to configure SMTP: ${error.message}`);
    }
  }

  /**
   * Test SMTP connection to verify configuration is working
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async testConnection() {
    try {
      if (!this.transporter) {
        return {
          success: false,
          error: "SMTP not configured. Call configureSMTP() first.",
        };
      }

      await this.transporter.verify();
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Send password reset email to user
   * @param {string} email - Recipient email address
   * @param {string} resetToken - Password reset token
   * @param {string} resetUrl - URL for password reset (should include token)
   * @returns {Promise<{success: boolean, messageId?: string, error?: string}>}
   */
  async sendPasswordResetEmail(email, resetToken, resetUrl) {
    try {
      // Check if password reset notifications are enabled
      const notificationSettings = await systemSettingsService.getSettingCategory('notifications');
      if (notificationSettings.passwordReset === false) {
        console.log('⚠️  Password reset email disabled in system settings');
        return {
          success: true,
          messageId: 'disabled-' + Date.now(),
          disabled: true
        };
      }

      // In test environment, skip actual email sending
      if (process.env.NODE_ENV === 'test') {
        return {
          success: true,
          messageId: 'test-message-id-' + Date.now(),
        };
      }

      // Configure SMTP if not already configured
      if (!this.transporter) {
        try {
          await this.configureSMTP();
        } catch (configError) {
          console.error('❌ SMTP Configuration Error:', configError.message);
          
          // In development mode, simulate email sending
          if (process.env.NODE_ENV === 'development') {
            console.log('\n🔧 DEVELOPMENT MODE - Email would be sent:');
            console.log('📧 To:', email);
            console.log('🔗 Reset URL:', resetUrl);
            console.log('🎫 Reset Token:', resetToken);
            console.log('⚠️  SMTP Error:', configError.message);
            console.log('💡 Configure SMTP in Organization settings to send real emails\n');
            
            return {
              success: true,
              messageId: 'dev-mode-' + Date.now(),
              devMode: true
            };
          }
          
          // In production, throw the error
          throw configError;
        }
      }

      // Test SMTP connection before sending
      try {
        await this.transporter.verify();
      } catch (verifyError) {
        console.error('❌ SMTP Verification Error:', verifyError.message);
        
        // In development mode, simulate email sending
        if (process.env.NODE_ENV === 'development') {
          console.log('\n🔧 DEVELOPMENT MODE - SMTP verification failed, simulating email:');
          console.log('📧 To:', email);
          console.log('🔗 Reset URL:', resetUrl);
          console.log('⚠️  SMTP Error:', verifyError.message);
          console.log('💡 Configure SMTP in Organization settings to send real emails\n');
          
          return {
            success: true,
            messageId: 'dev-mode-' + Date.now(),
            devMode: true
          };
        }
        
        // In production, throw the error
        throw verifyError;
      }

      const mailOptions = {
        from: this.smtpConfig.from,
        to: email,
        subject: "Password Reset Request",
        html: this._generatePasswordResetEmailTemplate(resetToken, resetUrl),
        text: this._generatePasswordResetEmailText(resetToken, resetUrl),
      };

      const info = await this.transporter.sendMail(mailOptions);

      console.log('✅ Password reset email sent successfully to:', email);

      return {
        success: true,
        messageId: info.messageId,
      };
    } catch (error) {
      console.error('❌ Email sending error:', error.message);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Generate HTML template for password reset email
   * @private
   * @param {string} resetToken - Password reset token
   * @param {string} resetUrl - URL for password reset
   * @returns {string} HTML email template
   */
  _generatePasswordResetEmailTemplate(resetToken, resetUrl) {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Password Reset Request</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
    }
    .container {
      background-color: #f9f9f9;
      border-radius: 5px;
      padding: 30px;
      border: 1px solid #ddd;
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #2c3e50;
      margin: 0;
    }
    .content {
      background-color: white;
      padding: 20px;
      border-radius: 5px;
    }
    .button {
      display: inline-block;
      padding: 12px 30px;
      background-color: #3498db;
      color: white;
      text-decoration: none;
      border-radius: 5px;
      margin: 20px 0;
      font-weight: bold;
    }
    .button:hover {
      background-color: #2980b9;
    }
    .token-box {
      background-color: #f0f0f0;
      padding: 15px;
      border-radius: 5px;
      font-family: monospace;
      word-break: break-all;
      margin: 15px 0;
    }
    .footer {
      margin-top: 30px;
      text-align: center;
      font-size: 12px;
      color: #777;
    }
    .warning {
      background-color: #fff3cd;
      border-left: 4px solid #ffc107;
      padding: 15px;
      margin: 20px 0;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Password Reset Request</h1>
    </div>
    
    <div class="content">
      <p>Hello,</p>
      
      <p>We received a request to reset your password. If you didn't make this request, you can safely ignore this email.</p>
      
      <p>To reset your password, click the button below:</p>
      
      <div style="text-align: center;">
        <a href="${resetUrl}" class="button">Reset Password</a>
      </div>
      
      <p>Or copy and paste this link into your browser:</p>
      <div class="token-box">${resetUrl}</div>
      
      <div class="warning">
        <strong>⚠️ Security Notice:</strong>
        <ul style="margin: 10px 0;">
          <li>This link will expire in 1 hour</li>
          <li>This link can only be used once</li>
          <li>Never share this link with anyone</li>
        </ul>
      </div>
      
      
    
    <div class="footer">
      <p>This is an automated message, please do not reply to this email.</p>
      <p>If you didn't request a password reset, please contact support immediately.</p>
    </div>
  </div>
</body>
</html>
    `.trim();
  }

  /**
   * Generate plain text version for password reset email
   * @private
   * @param {string} resetToken - Password reset token
   * @param {string} resetUrl - URL for password reset
   * @returns {string} Plain text email content
   */
  _generatePasswordResetEmailText(resetToken, resetUrl) {
    return `
Password Reset Request

Hello,

We received a request to reset your password. If you didn't make this request, you can safely ignore this email.

To reset your password, visit the following link:
${resetUrl}

Or use this reset token:
${resetToken}

SECURITY NOTICE:
- This link will expire in 1 hour
- This link can only be used once
- Never share this link with anyone

If you're having trouble, please contact support.

This is an automated message, please do not reply to this email.
    `.trim();
  }

  /**
   * Send a generic HTML email to one or more recipients
   * @param {string|string[]} to - Recipient(s)
   * @param {string} subject - Email subject
   * @param {string} html - HTML body
   * @returns {Promise<{success: boolean, messageId?: string, error?: string}>}
   */
  async sendGenericEmail(to, subject, html) {
    try {
      if (process.env.NODE_ENV === 'test') {
        return { success: true, messageId: 'test-' + Date.now() };
      }

      if (!this.transporter) {
        try {
          await this.configureSMTP();
        } catch (configError) {
          if (process.env.NODE_ENV === 'development') {
            console.log('🔧 DEV MODE — would send email to', to, ':', subject);
            return { success: true, messageId: 'dev-' + Date.now(), devMode: true };
          }
          throw configError;
        }
      }

      const mailOptions = {
        from: this.smtpConfig.from,
        to: Array.isArray(to) ? to.join(', ') : to,
        subject,
        html,
      };

      const info = await this.transporter.sendMail(mailOptions);
      console.log('✅ Email sent to', to, '— messageId:', info.messageId);
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error('❌ sendGenericEmail error:', error.message);
      return { success: false, error: error.message };
    }
  }
}

module.exports = EmailService;
