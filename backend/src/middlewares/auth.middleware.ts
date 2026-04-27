import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/env';
import { UnauthorizedError } from '../utils/errors';
import asyncHandler from '../utils/asyncHandler';
import prisma from '../config/db';
import context from '../utils/context';

interface DecodedToken {
  id: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  user?: any; // Using any for now to preserve legacy behavior of attaching full user object
  tenant?: any;
}

export const protect = asyncHandler(async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  let token: string | undefined;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw new UnauthorizedError('Not authorized to access this route');
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as DecodedToken;

    const user = await prisma.user.findUnique({
      where: { id: decoded.id }
    });

    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    req.user = user;

    // Cross-tenant security check
    if (req.tenant && user.tenantId !== req.tenant.id) {
      throw new UnauthorizedError('Not authorized: User does not belong to this tenant');
    }

    // Determine tenantId for context
    const tenantId = user.tenantId || (req.tenant ? req.tenant.id : null);

    // Run within context for automated auditing and sync logging
    const store = context.getStore() || {};
    context.run({ ...store, userId: user.id, tenantId: tenantId }, () => {
      next();
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError('Not authorized to access this route');
  }
});

export default protect;
