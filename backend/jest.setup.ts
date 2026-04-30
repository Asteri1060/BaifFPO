jest.setTimeout(30000);

// Silence console logs during tests except errors
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
};

// Load test utils after jest.setTimeout and console setup (dynamic require avoids hoisting)
require('./src/__tests__/setup/test-utils');
