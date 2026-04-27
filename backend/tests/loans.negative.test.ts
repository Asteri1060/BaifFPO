import { describe, it, expect, vi, beforeEach } from 'vitest';
import { loanService } from '../src/modules/loans/loan.service';
import { loanRepository } from '../src/modules/loans/loan.repository';
import { RequestStatus, RoleType } from '@prisma/client';

describe('Loans Negative Tests (Hardening Alignment)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('SHOULD block cross-SHG approval by SHG leaders', async () => {
    vi.spyOn(loanRepository, 'findById').mockResolvedValue({ 
      id: 'l1', status: RequestStatus.PENDING, shgId: 'target_shg' 
    } as any);

    await expect(loanService.shgLeaderApprove('l1', 't1', { 
      id: 'leader1', shgId: 'different_shg' 
    }))
      .rejects.toThrow(/Cross-SHG approval blocked/);
  });

  it('SHOULD block Admin approval if not in PENDING_ADMIN state', async () => {
    vi.spyOn(loanRepository, 'findById').mockResolvedValue({ 
      id: 'l1', status: RequestStatus.PENDING 
    } as any);

    await expect(loanService.adminApprove('l1', 't1', 'admin1'))
      .rejects.toThrow(/Admin approval requires PENDING_ADMIN status/);
  });

  it('SHOULD block rejection of an already APPROVED loan', async () => {
    vi.spyOn(loanRepository, 'findById').mockResolvedValue({ 
      id: 'l1', status: RequestStatus.APPROVED 
    } as any);

    await expect(loanService.rejectLoan('l1', 't1', { 
      id: 'any', roles: [RoleType.ADMIN] 
    }))
      .rejects.toThrow(/already APPROVED/);
  });
});
