const prisma = require('../../config/db');
const logger = require('../../config/logger');

/**
 * Log a system action to the audit_logs table
 * @param {Object} params
 * @param {string} params.userId - ID of the user performing the action
 * @param {string} params.action - Short description of the action (e.g., 'CREATE_REQUIREMENT')
 * @param {string} params.entity - Name of the affected entity (e.g., 'Requirement')
 * @param {string} params.entityId - ID of the affected entity
 * @param {Object} [params.oldValue] - Previous state of the entity
 * @param {Object} [params.newValue] - New state of the entity
 */
exports.logAction = async ({ userId, action, entity, entityId, oldValue, newValue }) => {
  try {
    const log = await prisma.auditLog.create({
      data: {
        userId,
        action,
        entity,
        entityId,
        oldValue: oldValue || {},
        newValue: newValue || {}
      }
    });
    
    logger.debug(`Audit Log Created: ${action} on ${entity}:${entityId}`);
    return log;
  } catch (error) {
    // We log the error but don't throw it to avoid breaking the main business flow
    logger.error('Failed to create audit log:', error);
  }
};
