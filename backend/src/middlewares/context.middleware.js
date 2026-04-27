const context = require('../utils/context');

module.exports = (req, res, next) => {
  const userId = req.user?.id || 'SYSTEM';
  context.run({ userId }, () => {
    next();
  });
};
