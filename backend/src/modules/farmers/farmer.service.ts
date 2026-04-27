import { FarmerRepository } from './farmer.repository';
import { NotFoundError, ConflictError, ValidationError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';
import { v4 as uuidv4 } from 'uuid';

const repo = new FarmerRepository();

interface RegisterFarmerInput {
  mobile: string;
  name: string;
  password?: string;
  fpoId: string;
  villageId?: string;
  address?: string;
  landholding?: number;
  aadhaar?: string;
  pan?: string;
  bankAccount?: any;
  geoTag?: any;
  crops?: { cropId: string; acreage?: number; season?: string; year?: number }[];
  tenantId: string;
}

interface ListFilters {
  page: number;
  limit: number;
  search?: string;
  fpoId?: string;
  villageId?: string;
  status?: string;
  tenantId: string;
}

export class FarmerService {
  /**
   * Register a new farmer with auto-generated membership ID.
   */
  async register(input: RegisterFarmerInput, actorId: string) {
    // Check duplicate mobile
    const existing = await repo.findByMobile(input.mobile);
    if (existing) {
      throw new ConflictError('A user with this mobile number already exists');
    }

    // Generate unique membership ID: FPO-YYYY-XXXXX
    const year = new Date().getFullYear();
    const count = await repo.countFarmersByFpo(input.fpoId);
    const membershipId = `FPO-${year}-${String(count + 1).padStart(5, '0')}`;

    const farmer = await repo.create({
      user: {
        mobile: input.mobile,
        name: input.name,
        password: input.password || uuidv4().slice(0, 8), // temp password for OTP-only users
        tenantId: input.tenantId,
      },
      membershipId,
      fpoId: input.fpoId,
      villageId: input.villageId,
      address: input.address,
      landholding: input.landholding,
      aadhaar: input.aadhaar,
      pan: input.pan,
      bankAccount: input.bankAccount,
      geoTag: input.geoTag,
      crops: input.crops,
    });

    await logAudit({
      actorId,
      tenantId: input.tenantId,
      action: 'REGISTER_FARMER',
      entity: 'Farmer',
      entityId: farmer.id,
      after: { membershipId, mobile: input.mobile },
    });

    return farmer;
  }

  async getByUserId(userId: string) {
    const farmer = await repo.findByUserId(userId);
    if (!farmer) throw new NotFoundError('Farmer profile not found');
    return farmer;
  }

  async getById(id: string) {
    const farmer = await repo.findById(id);
    if (!farmer) throw new NotFoundError('Farmer not found');
    return farmer;
  }

  async update(id: string, data: any, actorId: string) {
    const farmer = await repo.findById(id);
    if (!farmer) throw new NotFoundError('Farmer not found');

    const updated = await repo.update(id, data);

    await logAudit({
      actorId,
      tenantId: farmer.user.tenantId,
      action: 'UPDATE_FARMER',
      entity: 'Farmer',
      entityId: id,
      before: farmer,
      after: updated,
    });

    return updated;
  }

  async list(filters: ListFilters) {
    const { page, limit, ...rest } = filters;
    const skip = (page - 1) * limit;
    const [data, total] = await repo.findMany({ ...rest, skip, take: limit });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getTransactionHistory(farmerId: string, page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [data, total] = await repo.getTransactions(farmerId, skip, limit);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async deactivate(id: string, actorId: string) {
    const farmer = await repo.findById(id);
    if (!farmer) throw new NotFoundError('Farmer not found');

    await repo.deactivate(id);

    await logAudit({
      actorId,
      tenantId: farmer.user.tenantId,
      action: 'DEACTIVATE_FARMER',
      entity: 'Farmer',
      entityId: id,
    });
  }
}
