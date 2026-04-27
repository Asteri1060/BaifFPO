import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../../config/env';
import { UnauthorizedError } from '../utils/errors';
import { RoleType } from '@prisma/client';
import context from '../utils/context';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    roles: RoleType[];
    tenantId: string;
  };
}

export const authMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new UnauthorizedError('No token provided'));
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    
    req.user = {
      id: decoded.userId,
      roles: decoded.roles,
      tenantId: decoded.tenantId
    };

    // Set AsyncLocalStorage context for trace/audit usage if needed
    context.run({ 
      userId: decoded.userId, 
      tenantId: decoded.tenantId, 
      role: decoded.roles[0] 
    }, () => {
      next();
    });

  } catch (err) {
    return next(new UnauthorizedError('Invalid or expired token'));
  }
};

export default authMiddleware;
