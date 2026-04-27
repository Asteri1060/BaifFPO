const logger = require('../config/logger');

/**
 * Send SMS notification (Mocked)
 */
exports.sendSMS = async (mobile, message) => {
    logger.info(`[SMS-MOCK] To: ${mobile}, Message: ${message}`);
    return true;
};

/**
 * Send Email notification (Mocked)
 */
exports.sendEmail = async (email, subject, body) => {
    logger.info(`[EMAIL-MOCK] To: ${email}, Subject: ${subject}`);
    return true;
};

/**
 * Send In-App notification (Save to DB)
 */
exports.sendInApp = async (prisma, userId, tenantId, title, message) => {
    return await prisma.notification.create({
        data: {
            userId,
            tenantId,
            title,
            message,
            read: false,
            type: 'SYSTEM'
        }
    });
};
