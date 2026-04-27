import { usersRepository } from './users.repository';
import { NotFoundError } from '../../shared/utils/errors';
import { Prisma } from '@prisma/client';

export class UsersService {
  async getProfile(id: string) {
    const user = await usersRepository.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return user;
  }

  async getAllUsers(tenantId?: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [users, total] = await Promise.all([
      usersRepository.findAll(tenantId, skip, limit),
      usersRepository.count(tenantId)
    ]);

    return {
      users,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    };
  }

  async updateProfile(id: string, data: any) {
    const user = await usersRepository.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    return usersRepository.update(id, data);
  }

  async deactivateUser(id: string) {
    const user = await usersRepository.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    return usersRepository.delete(id);
  }
}

export const usersService = new UsersService();
export default usersService;
