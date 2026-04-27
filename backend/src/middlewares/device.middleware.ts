import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

export interface DeviceInfo {
  deviceId: string;
  deviceName: string;
  ip: string;
  userAgent: string;
}

declare global {
  namespace Express {
    interface Request {
      deviceInfo?: DeviceInfo;
    }
  }
}

/**
 * Device Middleware — extracts device identity from request headers.
 * Required for multi-device session control per the hardening spec.
 *
 * Clients should send:
 *   X-Device-ID: <stable-uuid-per-device>      (generated once on client and stored)
 *   X-Device-Name: "Dinesh's Android Phone"   (optional, human-readable)
 */
export const deviceMiddleware = (req: Request, _res: Response, next: NextFunction): void => {
  const deviceId = (req.headers['x-device-id'] as string) || uuidv4();
  const deviceName = (req.headers['x-device-name'] as string) || 'Unknown Device';
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const userAgent = req.headers['user-agent'] || 'unknown';

  req.deviceInfo = { deviceId, deviceName, ip, userAgent };
  next();
};

export default deviceMiddleware;
