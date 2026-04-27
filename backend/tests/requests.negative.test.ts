import { describe, it, expect, vi } from 'vitest';
import { requestsService } from '../src/modules/requests/requests.service';
import { requestsRepository } from '../src/modules/requests/requests.repository';
import { RequestStatus, RoleType } from '@prisma/client';

describe('Requests Negative Tests (Hardening)', () => {
  it('SHOULD block duplicate active requests of same type', async () => {
    vi.spyOn(requestsRepository, 'findActiveRequest').mockResolvedValue({ id: 'r1' } as any);

    await expect(requestsService.createRequest({ type: 'LOAN' }, 't1', 'u1'))
      .rejects.toThrow(/already have an active LOAN request/);
  });

  it('SHOULD block illegal state transitions (e.g. APPROVED back to PENDING)', async () => {
    vi.spyOn(requestsRepository, 'findById').mockResolvedValue({ 
      id: 'r1', status: RequestStatus.APPROVED, shgId: 's1' 
    } as any);

    await expect(requestsService.processApproval('r1', { 
      id: 'a1', roles: [RoleType.ADMIN], tenantId: 't1' 
    }, 'APPROVE'))
      .rejects.toThrow(/Illegal transition/);
  });

  it('SHOULD block cross-SHG approval by SHG leaders', async () => {
    vi.spyOn(requestsRepository, 'findById').mockResolvedValue({ 
      id: 'r1', status: RequestStatus.PENDING, shgId: 'target_shg' 
    } as any);

    await expect(requestsService.processApproval('r1', { 
      id: 'l1', roles: [RoleType.SHG_LEADER], tenantId: 't1', shgId: 'different_shg' 
    }, 'APPROVE'))
      .rejects.toThrow(/Cross-SHG approval blocked/);
  });
});
