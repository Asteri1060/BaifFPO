const { v4: uuidv4 } = require('uuid');
const context = require('../utils/context');

/**
 * Request Context Middleware
 * Generates a unique requestId and initializes the async context store.
 */
module.exports = (req, res, next) => {
  const requestId = req.headers['x-request-id'] || uuidv4();
  res.setHeader('X-Request-Id', requestId);
  
  context.run({ requestId }, () => {
    next();
  });
};
