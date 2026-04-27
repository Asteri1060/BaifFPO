import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger';
import { errorResponse } from '../shared/utils/apiResponse';
import { AppError } from '../shared/utils/errors';
import { ZodError } from 'zod';
import { NODE_ENV } from '../config/env';

export const errorMiddleware = (err: any, req: Request, res: Response, next: NextFunction) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Something went very wrong!';

  // Handle Zod Validation Errors
  if (err instanceof ZodError || err.name === 'ZodError') {
    statusCode = 400;
    message = 'Validation failed';
    const issues = err.issues || (err as any).errors || [];
    return errorResponse(res, message, statusCode, {
      errors: Array.isArray(issues) ? issues.map((e: any) => ({
        path: e.path ? e.path.join('.') : '',
        message: e.message
      })) : []
    });
  }

  if (NODE_ENV === 'development') {
    logger.error(err);
    return errorResponse(res, message, statusCode, {
      stack: err.stack,
      error: err
    });
  }

  // Production error handling
  if (err.isOperational) {
    return errorResponse(res, message, statusCode);
  }

  // Programming or other unknown error: don't leak error details
  logger.error('ERROR 💥', err);
  return errorResponse(res, 'Something went very wrong!', 500);
};

export default errorMiddleware;
