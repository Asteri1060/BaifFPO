import pino from 'pino';
import { LOG_LEVEL, NODE_ENV } from './env';

const logger = pino({
  level: LOG_LEVEL as string,
  transport: NODE_ENV === 'development' ? {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'SYS:standard'
    }
  } : undefined
});

export default logger;
