import http from 'http';
import app from './app';
import { PORT, NODE_ENV } from './config/env';
import logger from './config/logger';
import prisma from './config/db';
import { startWorkers } from './workers';
import { initWebSocket } from './config/websocket';

async function bootstrap() {
  try {
    // Test DB connection
    await prisma.$connect();
    logger.info('✅ Database connected successfully');

    // Start Background Workers
    startWorkers();

    // Create HTTP server
    const server = http.createServer(app);

    // Initialize WebSocket for real-time dashboards
    initWebSocket(server);

    server.listen(PORT, () => {
      logger.info(`🚀 FPO Platform running in ${NODE_ENV} mode on port ${PORT}`);
      logger.info(`📚 API Docs: http://localhost:${PORT}/api/docs`);
    });

    // Graceful Shutdown
    const shutdown = async () => {
      logger.info('Shutting down server...');
      server.close(async () => {
        logger.info('HTTP server closed');
        await prisma.$disconnect();
        logger.info('Database disconnected');
        process.exit(0);
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);

  } catch (error) {
    logger.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

bootstrap();

process.on('unhandledRejection', (err: any) => {
  logger.error('UNHANDLED REJECTION! Shutting down...', err);
  process.exit(1);
});

process.on('uncaughtException', (err: any) => {
  logger.error('UNCAUGHT EXCEPTION! Shutting down...', err);
  process.exit(1);
});
