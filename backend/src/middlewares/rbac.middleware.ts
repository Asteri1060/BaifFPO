import { Request, Response, NextFunction } from 'express';
import { RoleType } from '@prisma/client';

/**
 * RBAC middleware — checks user roles against allowed roles.
 * Supports multiple roles per user (array check).
 */
export const authorize = (...allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    // If no roles specified, allow any authenticated user
    if (allowedRoles.length === 0) {
      return next();
    }

    // Check if user has any of the allowed roles
    const userRoles: string[] = Array.isArray(user.roles) ? user.roles : [user.roles];
    const hasRole = userRoles.some(role => allowedRoles.includes(role));

    if (!hasRole) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Insufficient permissions',
        details: `Required roles: ${allowedRoles.join(', ')}`,
      });
    }

    next();
  };
};
