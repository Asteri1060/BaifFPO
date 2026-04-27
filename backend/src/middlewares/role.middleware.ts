import { Response, NextFunction } from 'express';
import { ForbiddenError } from '../utils/errors';
import { AuthenticatedRequest } from './auth.middleware';

/**
 * Middleware to restrict access based on user roles.
 * @param allowedRoles List of roles that are allowed to access the route.
 */
export const restrictTo = (...allowedRoles: string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `User role ${req.user?.role || 'unknown'} is not authorized to access this route`
        )
      );
    }
    next();
  };
};

export default restrictTo;
