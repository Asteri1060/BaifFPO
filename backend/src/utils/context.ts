import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContext {
  userId?: string;
  tenantId?: string;
  role?: string;
}

const context = new AsyncLocalStorage<RequestContext>();

export default context;
