import { Request, Response, NextFunction } from 'express';
import prisma from '../config/db';
import context from '../utils/context';

interface TenantRequest extends Request {
  tenant?: any;
}

/**
 * Tenant identification middleware.
 * Ensures each request is associated with a valid tenant.
 */
export const tenantMiddleware = async (req: TenantRequest, res: Response, next: NextFunction) => {
  // Get tenant from subdomain (e.g., tenant1.api.example.com) or header (X-Tenant-Id)
  const subdomain = req.hostname.split('.')[0];
  const tenantIdFromHeader = req.headers['x-tenant-id'] as string | undefined;

  const tenantIdentifier = tenantIdFromHeader || subdomain;

  // Handle default tenant for local development/health checks
  if (!tenantIdentifier || ['localhost', '127', 'api'].includes(tenantIdentifier)) {
    if (process.env.NODE_ENV === 'development') {
      try {
        const defaultTenant = await (prisma as any).tenant.findFirst({
          where: { subdomain: 'default' }
        });
        if (defaultTenant) {
          req.tenant = defaultTenant;
          return next();
        }
      } catch (err) {
        console.error('Default tenant lookup failed:', err);
      }
    }
    return res.status(400).json({ error: 'Tenant identifier missing' });
  }

  try {
    const tenant = await (prisma as any).tenant.findFirst({
      where: {
        OR: [
          { id: tenantIdentifier },
          { subdomain: tenantIdentifier }
        ],
        isActive: true
      }
    });

    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found or inactive' });
    }

    // Attach tenant to request
    req.tenant = tenant;
    
    // Propagate tenantId to context
    const store = context.getStore() || {};
    context.run({ ...store, tenantId: tenant.id }, () => {
      next();
    });
  } catch (error) {
    console.error('Tenant lookup error:', error);
    res.status(500).json({ error: 'Internal server error during tenant identification' });
  }
};