import './notification.worker';
import './report.worker'; // Report async processing — matches 'Celery/BullMQ' node in architecture
import logger from '../config/logger';

export const startWorkers = () => {
  logger.info('👷 Background workers started (notification + report)');
};
