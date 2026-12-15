import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { CreateChangeRequestInput } from './profile.schemas.js';

/** Name and gender are fixed once set; people ask an admin to change them. One open request per field. */
@Injectable()
export class ChangeRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, input: CreateChangeRequestInput) {
    const open = await this.prisma.profileChangeRequest.findFirst({
      where: { userId, field: input.field, status: 'PENDING' },
      select: { id: true },
    });
    if (open) {
      throw new ConflictException({
        code: 'request_pending',
        message: 'You already have a pending request for this.',
      });
    }
    return this.toDto(
      await this.prisma.profileChangeRequest.create({
        data: { userId, field: input.field, newValue: input.newValue },
      }),
    );
  }

  async list(userId: string) {
    const rows = await this.prisma.profileChangeRequest.findMany({
      where: { userId },
      orderBy: { id: 'desc' },
      take: 20,
    });
    return rows.map((r) => this.toDto(r));
  }

  private toDto(r: {
    id: string;
    field: 'NAME' | 'GENDER';
    newValue: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    reason: string | null;
    createdAt: Date;
  }) {
    return {
      id: r.id,
      field: r.field,
      newValue: r.newValue,
      status: r.status,
      reason: r.reason,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
