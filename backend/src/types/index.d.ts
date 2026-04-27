import { Tenant } from './tenant.types';

declare global {
  namespace Express {
    interface Request {
      tenant?: Tenant;
    }
  }
}
