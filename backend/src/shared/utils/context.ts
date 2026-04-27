import { AsyncLocalStorage } from 'async_hooks';

export interface ContextData {
  userId: string;
  tenantId: string;
  role?: string;
}

const context = new AsyncLocalStorage<ContextData>();

export default context;
