import { Request, Response, NextFunction } from 'express';

/**
 * Sync Middleware
 * Handles request-level synchronization logic such as tracking client timestamps
 * and ensuring sync headers are processed.
 */
export const syncMiddleware = (req: Request, res: Response, next: NextFunction) => {
  // Capture client-side sync metadata if provided
  const clientSyncId = req.headers['x-sync-id'];
  const clientTimestamp = req.headers['x-client-timestamp'];

  if (clientSyncId) {
    (req as any).syncId = clientSyncId;
  }

  if (clientTimestamp) {
    (req as any).clientTimestamp = clientTimestamp;
  }

  // Verification that sync logging is active for this request context
  // This helps in debugging offline-first synchronization traces
  
  next();
};
