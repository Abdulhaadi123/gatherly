import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { encrypt } from '../../common/crypto/encryption.js';
import type { Env } from '../../config/env.schema.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { hostBalance } from './ledger.js';
import { PROOF_FOLDER, type SubmitPaymentInput } from './payments.schemas.js';

export const INSTRUCTIONS_KEY = 'payment_instructions';

const nothingToPay = () =>
  new ConflictException({
    code: 'nothing_to_pay',
    message: 'There is no ticket waiting for payment.',
  });

/**
 * Manual verification (ADR 0005, option C): the buyer transfers to the platform's account and sends
 * the receipt, a person checks it. A gateway can later write the same `Payment` rows.
 */
@Injectable()
export class PaymentsService {
  private readonly key: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: ImageUploadsService,
    config: ConfigService<Env, true>,
  ) {
    this.key = config.get('ENCRYPTION_KEY', { infer: true });
  }

  async instructions() {
    const row = await this.prisma.appSetting.findUnique({ where: { key: INSTRUCTIONS_KEY } });
    return { instructions: typeof row?.value === 'string' ? row.value : '' };
  }

  proofTicket(userId: string, contentType: AllowedImageType, sizeBytes: number) {
    return this.uploads.createTicket(userId, PROOF_FOLDER, contentType, sizeBytes);
  }

  /** "I have paid." Repeating it while the first is being checked reports that one. */
  async submit(userId: string, eventId: string, input: SubmitPaymentInput) {
    const seat = await this.prisma.registration.findUnique({
      where: { eventId_userId: { eventId, userId } },
      select: {
        id: true,
        status: true,
        ticketType: { select: { priceMinor: true } },
        event: { select: { status: true, endsAt: true } },
        payments: {
          where: { status: { in: ['SUBMITTED', 'VERIFIED'] } },
          select: { id: true, status: true },
        },
      },
    });
    const sent = seat?.payments[0];
    if (sent) return { id: sent.id, status: sent.status as 'SUBMITTED' | 'VERIFIED' };
    if (
      !seat?.ticketType ||
      seat.status !== 'PAYMENT_PENDING' ||
      // No money is taken for an event that was cancelled or is over.
      seat.event.status !== 'PUBLISHED' ||
      seat.event.endsAt.getTime() <= Date.now()
    )
      throw nothingToPay();
    const { priceMinor } = seat.ticketType;
    const proofKey = await this.uploads.verify(userId, PROOF_FOLDER, input.proofKey);

    try {
      const payment = await this.prisma.$transaction(async (tx) => {
        // Claims the seat for this receipt: it can no longer be released as unpaid.
        const claimed = await tx.registration.updateMany({
          where: { id: seat.id, status: 'PAYMENT_PENDING' },
          data: { paymentDueAt: null },
        });
        if (claimed.count === 0) throw nothingToPay();
        return tx.payment.create({
          data: {
            userId,
            purpose: 'TICKET',
            registrationId: seat.id,
            eventId,
            amountMinor: priceMinor,
            provider: 'MANUAL_BANK',
            providerRef: input.reference.toUpperCase(),
            proofKey,
            status: 'SUBMITTED',
          },
          select: { id: true },
        });
      });
      return { id: payment.id, status: 'SUBMITTED' as const };
    } catch (error) {
      // One receipt pays for one ticket.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException({
          code: 'reference_used',
          message: 'This transaction number was already used.',
        });
      throw error;
    }
  }

  async requestRefund(userId: string, eventId: string, reason: string, accountDetails: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { userId, eventId, status: 'VERIFIED' },
      select: {
        id: true,
        refunds: {
          where: { status: { not: 'REJECTED' } },
          select: { id: true, accountDetailsEncrypted: true },
        },
      },
    });
    if (!payment)
      throw new NotFoundException({
        code: 'payment_not_found',
        message: 'There is no confirmed payment to refund.',
      });
    const accountDetailsEncrypted = encrypt(accountDetails, this.key);
    const open = payment.refunds[0];
    // A refund opened by cancelling the event waits for the account to send it to.
    if (open) {
      if (open.accountDetailsEncrypted)
        throw new ConflictException({
          code: 'refund_already_requested',
          message: 'Your refund is already being handled.',
        });
      await this.prisma.refundRequest.update({
        where: { id: open.id },
        data: { accountDetailsEncrypted },
      });
      return { id: open.id, status: 'OPEN' as const };
    }
    const made = await this.prisma.refundRequest.create({
      data: { paymentId: payment.id, userId, reason, accountDetailsEncrypted },
      select: { id: true },
    });
    return { id: made.id, status: 'OPEN' as const };
  }

  async payoutAccount(userId: string) {
    const row = await this.prisma.hostPayoutAccount.findUnique({
      where: { userId },
      select: { method: true, accountTitle: true, accountLast4: true },
    });
    return {
      account: row
        ? { method: row.method, accountTitle: row.accountTitle, last4: row.accountLast4 }
        : null,
    };
  }

  async setPayoutAccount(
    userId: string,
    input: { method: 'BANK' | 'WALLET'; accountTitle: string; accountNumber: string },
  ) {
    const data = {
      method: input.method,
      accountTitle: input.accountTitle,
      accountNumberEncrypted: encrypt(input.accountNumber, this.key),
      accountLast4: input.accountNumber.slice(-4),
      verifiedAt: null,
    };
    await this.prisma.hostPayoutAccount.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return this.payoutAccount(userId);
  }

  async earnings(userId: string) {
    const [owed, paid] = await Promise.all([
      hostBalance(this.prisma, userId),
      this.prisma.payout.aggregate({
        where: { hostId: userId, status: 'SENT' },
        _sum: { amountMinor: true },
      }),
    ]);
    return { ...owed, paidOutMinor: paid._sum.amountMinor ?? 0 };
  }
}
