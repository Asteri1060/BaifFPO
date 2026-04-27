import { describe, it, expect, vi } from 'vitest';
import { productsService } from '../src/modules/products/products.service';
import { productsRepository } from '../src/modules/products/products.repository';

describe('Stock Negative Tests (Hardening)', () => {
  it('SHOULD block stock reduction below zero', async () => {
    vi.spyOn(productsRepository, 'findById').mockResolvedValue({ 
      id: 'p1', stock: { quantity: 10 } 
    } as any);

    await expect(productsService.updateStock('p1', -15, 'SALE', 't1', 'actor1'))
      .rejects.toThrow(/Insufficient stock/);
  });

  it('SHOULD throw error if stock record is missing during update', async () => {
    vi.spyOn(productsRepository, 'findById').mockResolvedValue({ id: 'p1' } as any); // no .stock

    await expect(productsService.updateStock('p1', 5, 'ADJUSTMENT', 't1', 'u1'))
      .rejects.toThrow(/stock record not found/);
  });
});
