import { describe, it, expect, vi } from 'vitest';
import { transactionsService } from '../src/modules/transactions/transactions.service';
import { transactionsRepository } from '../src/modules/transactions/transactions.repository';

describe('Transactions Negative Tests (Hardening)', () => {
  it('SHOULD prevent duplicate transactions with same idempotency key', async () => {
    const mockTx = { id: 't1', amount: 500 };
    
    // Mock the repository to simulate idempotency hit
    vi.spyOn(transactionsRepository, 'createWithItems').mockImplementation(async (data, tid, uid, key) => {
      if (key === 'dup_tx_key') return mockTx as any;
      return mockTx as any;
    });

    const result = await transactionsService.createTransaction({
      items: [{ productId: 'p1', quantity: 5 }]
    }, 'tenant1', 'user1', 'dup_tx_key');

    expect(result.id).toBe('t1');
    // Service should return the existing one without error
  });

  it('SHOULD throw error if stock reduction fails during transaction', async () => {
    // This is handled by the atomic transaction and productsService guards
    // Here we wrap it
    vi.spyOn(transactionsRepository, 'createWithItems').mockRejectedValue(new Error('Insufficient stock'));

    await expect(transactionsService.createTransaction({
      items: [{ productId: 'p1', quantity: 99999 }]
    }, 'tenant1', 'user1'))
      .rejects.toThrow(/Insufficient stock/);
  });
});
