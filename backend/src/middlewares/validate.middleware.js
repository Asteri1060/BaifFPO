const { ValidationError } = require('../utils/errors');

module.exports = (schema) => (req, res, next) => {
  try {
    schema.parse({
      body: req.body,
      query: req.query,
      params: req.params,
    });
    next();
  } catch (error) {
    next(new ValidationError('Validation failed', error.errors));
  }
};
