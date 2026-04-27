export type SyncAction = 'CREATE' | 'UPDATE' | 'DELETE';

export interface SyncPayload {
  tenantId: string;
  modelName: string;
  recordId: string;
  action: SyncAction;
  payload: any;
}
