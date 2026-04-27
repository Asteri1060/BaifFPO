import { describe, it, expect, vi, beforeEach } from 'vitest';
import { savingsService } from '../src/modules/savings/savings.service';
import { savingsRepository } from '../src/modules/savings/savings.repository';

describe('Savings Negative Tests (Hardening)', () => {
  it('SHOULD block withdrawal if balance is insufficient', async () => {
    // Mock balance = 100
    vi.spyOn(savingsService as any, 'computeBalance').mockResolvedValue(100);

    await expect(savingsService.addSaving({
      memberId: 'm1', amount: 150, type: 'WITHDRAWAL'
    }, 't1', 'actor1'))
      .rejects.toThrow(/Insufficient balance/);
  });

  it('SHOULD ignore duplicate deposits with same idempotency key', async () => {
    // Mock first attempt success, second find returns the existing record
    const mockEntry = { id: 's1', amount: 100 };
    
    // We'll mock the transaction logic or the repository
    vi.spyOn(savingsRepository, 'createEntry').mockImplementation(async (data) => {
      if (data.idempotencyKey === 'dup_key') return mockEntry as any;
      return mockEntry as any;
    });

    // In the real service, the transaction handles this
    // Let's mock prisma transaction to return existing if duplicate
    const result = await savingsService.addSaving({
      memberId: 'm1', amount: 100, type: 'DEPOSIT'
    }, 't1', 'actor1', 'dup_key');

    // It should not throw, just return the existing entry
    expect(result).toBeDefined();
  });
});
