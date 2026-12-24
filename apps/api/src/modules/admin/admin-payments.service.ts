import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { decrypt } from '../../common/crypto/encryption.js';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { Env } from '../../config/env.schema.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { openRefunds } from '../events/cancel-event.js';
import { releaseSeat } from '../events/seats.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { hostBalance, hostsToPay, recordRefund, recordSale } from '../payments/ledger.js';
import { INSTRUCTIONS_KEY } from '../payments/payments.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import type { AdminPaymentListQuery, AdminRefundListQuery } from './admin-payments.schemas.js';
import { AuditService } from './audit.service.js';

interface Actor {
  adminId: string;
  ip?: string;
}

const PAY_AGAIN_MS = 24 * 3_600_000;
/** The most owed come first; paying them brings up the next. */
const PAYOUTS_LISTED = 200;
const person = { select: { id: true, displayName: true, email: true } } as const;
const eventRef = { select: { id: true, title: true } } as const;

const handled = () =>
  new ConflictException({ code: 'already_resolved', message: 'Someone already handled this.' });

/** The finance desk: checking receipts, refunds and paying hosts. Every step is audited. */
@Injectable()
export class AdminPaymentsService {
  private readonly key: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
    config: ConfigService<Env, true>,
  ) {
    this.key = config.get('ENCRYPTION_KEY', { infer: true });
  }

  async payments(query: AdminPaymentListQuery) {
    const rows = await this.prisma.payment.findMany({
      where: { status: query.status },
      select: {
        id: true,
        status: true,
        amountMinor: true,
        providerRef: true,
        proofKey: true,
        createdAt: true,
        user: person,
        event: eventRef,
      },
      // Oldest first: whoever has waited longest is checked next.
      ...cursorArgs(query, [{ id: 'asc' }]),
    });
    const urls = new Map(
      await Promise.all(
        rows.map(
          async (r) => [r.id, r.proofKey ? await this.uploads.url(r.proofKey) : null] as const,
        ),
      ),
    );
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      status: r.status,
      amountMinor: r.amountMinor,
      reference: r.providerRef,
      proofUrl: urls.get(r.id) ?? null,
      user: r.user,
      event: r.event,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /** The money arrived: the seat is confirmed and the sale goes into the ledger, exactly once. */
  async verify(actor: Actor, paymentId: string) {
    const done = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.payment.updateMany({
        where: { id: paymentId, status: 'SUBMITTED' },
        data: { status: 'VERIFIED', verifiedById: actor.adminId, verifiedAt: new Date() },
      });
      if (moved.count === 0) throw handled();
      const payment = await tx.payment.findUniqueOrThrow({
        where: { id: paymentId },
        select: {
          userId: true,
          amountMinor: true,
          registrationId: true,
          event: { select: { id: true, title: true, hostId: true, status: true } },
        },
      });
      const { event } = payment;
      if (!event?.hostId || !payment.registrationId) throw handled();
      await recordSale(tx, {
        paymentId,
        buyerId: payment.userId,
        hostId: event.hostId,
        amountMinor: payment.amountMinor,
      });
      await tx.registration.updateMany({
        where: { id: payment.registrationId, status: 'PAYMENT_PENDING' },
        data: { status: 'CONFIRMED', confirmedAt: new Date(), paymentDueAt: null },
      });
      // Cancelled while the receipt was waiting: the money goes back.
      if (event.status === 'CANCELLED') await openRefunds(tx, event.id);
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'payment.verify',
          entityType: 'payment',
          entityId: paymentId,
          ip: actor.ip,
        },
        tx,
      );
      return { userId: payment.userId, event };
    });
    await this.notifications.notifySafely(done.userId, {
      type: 'event_confirmed',
      data: { route: `/events/${done.event.id}`, name: done.event.title },
    });
    return { id: paymentId, status: 'VERIFIED' };
  }

  /** The receipt does not check out: the buyer gets another day to send the right one. */
  async reject(actor: Actor, paymentId: string, reason?: string) {
    const done = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: { id: paymentId, status: 'SUBMITTED' },
        select: {
          userId: true,
          providerRef: true,
          registrationId: true,
          event: { select: { id: true, title: true } },
        },
      });
      if (!payment) throw handled();
      const moved = await tx.payment.updateMany({
        where: { id: paymentId, status: 'SUBMITTED' },
        // The number is freed so the right person can use it; the audit row keeps it.
        data: {
          status: 'FAILED',
          providerRef: null,
          verifiedById: actor.adminId,
          verifiedAt: new Date(),
        },
      });
      if (moved.count === 0) throw handled();
      if (payment.registrationId)
        await tx.registration.updateMany({
          where: { id: payment.registrationId, status: 'PAYMENT_PENDING' },
          data: { paymentDueAt: new Date(Date.now() + PAY_AGAIN_MS) },
        });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'payment.reject',
          entityType: 'payment',
          entityId: paymentId,
          metadata: { reason, reference: payment.providerRef },
          ip: actor.ip,
        },
        tx,
      );
      return payment;
    });
    if (done.event)
      await this.notifications.notifySafely(done.userId, {
        type: 'event_payment_rejected',
        data: { route: `/events/${done.event.id}`, name: done.event.title },
      });
    return { id: paymentId, status: 'FAILED' };
  }

  async refunds(query: AdminRefundListQuery) {
    const rows = await this.prisma.refundRequest.findMany({
      where: { status: query.status },
      select: {
        id: true,
        status: true,
        reason: true,
        accountDetailsEncrypted: true,
        createdAt: true,
        user: person,
        payment: { select: { amountMinor: true, event: eventRef } },
      },
      ...cursorArgs(query, [{ id: 'asc' }]),
    });
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      status: r.status,
      reason: r.reason,
      amountMinor: r.payment.amountMinor,
      accountDetails: r.accountDetailsEncrypted
        ? decrypt(r.accountDetailsEncrypted, this.key)
        : null,
      user: r.user,
      event: r.payment.event,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async decideRefund(actor: Actor, refundId: string, decision: 'approve' | 'reject') {
    const status = decision === 'approve' ? ('APPROVED' as const) : ('REJECTED' as const);
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.refundRequest.updateMany({
        where: { id: refundId, status: 'OPEN' },
        data: { status, handledById: actor.adminId, handledAt: new Date() },
      });
      if (moved.count === 0) throw handled();
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: `refund.${decision}`,
          entityType: 'refund',
          entityId: refundId,
          ip: actor.ip,
        },
        tx,
      );
    });
    await this.tellBuyer(
      refundId,
      decision === 'approve' ? 'event_refund_approved' : 'event_refund_rejected',
    );
    return { id: refundId, status };
  }

  /** The money has been sent back: reverse the sale and free the seat. */
  async markRefunded(actor: Actor, refundId: string) {
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.refundRequest.updateMany({
        where: { id: refundId, status: 'APPROVED' },
        data: { status: 'PAID', handledById: actor.adminId, handledAt: new Date() },
      });
      if (moved.count === 0) throw handled();
      const { payment } = await tx.refundRequest.findUniqueOrThrow({
        where: { id: refundId },
        select: {
          payment: {
            select: {
              id: true,
              eventId: true,
              registration: { select: { id: true, ticketTypeId: true } },
            },
          },
        },
      });
      await tx.payment.update({ where: { id: payment.id }, data: { status: 'REFUNDED' } });
      await recordRefund(tx, payment.id);
      if (payment.registration && payment.eventId) {
        const gone = await tx.registration.updateMany({
          where: { id: payment.registration.id, status: 'CONFIRMED' },
          data: { status: 'REFUNDED', cancelledAt: new Date() },
        });
        if (gone.count === 1)
          await releaseSeat(tx, payment.eventId, payment.registration.ticketTypeId);
      }
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'refund.paid',
          entityType: 'refund',
          entityId: refundId,
          ip: actor.ip,
        },
        tx,
      );
    });
    await this.tellBuyer(refundId, 'event_refund_sent');
    return { id: refundId, status: 'PAID' };
  }

  /** Someone waiting for their money hears about every step, not only when they look. */
  private async tellBuyer(refundId: string, type: string) {
    const refund = await this.prisma.refundRequest.findUniqueOrThrow({
      where: { id: refundId },
      select: {
        userId: true,
        payment: { select: { event: { select: { id: true, title: true } } } },
      },
    });
    const event = refund.payment.event;
    if (!event) return;
    await this.notifications.notifySafely(refund.userId, {
      type,
      data: { route: `/events/${event.id}`, name: event.title },
    });
  }

  /** Hosts with money that can be sent now, with the account to send it to. */
  async payoutsDue() {
    const due = await hostsToPay(this.prisma, PAYOUTS_LISTED);
    const hosts = await this.prisma.user.findMany({
      where: { id: { in: due.map((d) => d.hostId) } },
      select: { id: true, displayName: true, email: true, payoutAccount: true },
    });
    const byId = new Map(hosts.map((host) => [host.id, host]));
    return {
      items: due.flatMap(({ hostId, availableMinor }) => {
        const host = byId.get(hostId);
        if (!host) return [];
        const account = host.payoutAccount;
        return [
          {
            host: { id: host.id, displayName: host.displayName, email: host.email },
            availableMinor,
            account: account
              ? {
                  provider: account.provider,
                  accountTitle: account.accountTitle,
                  accountNumber: decrypt(account.accountNumberEncrypted, this.key),
                }
              : null,
          },
        ];
      }),
    };
  }

  /** Records a transfer of everything available to one host. */
  payOut(actor: Actor, hostId: string, reference: string) {
    return this.prisma.$transaction(async (tx) => {
      // Payouts to one host take turns, so the same money is never recorded twice.
      const locked = await tx.$queryRaw<unknown[]>`
        SELECT 1 FROM "host_payout_accounts" WHERE "userId" = ${hostId}::uuid FOR UPDATE`;
      if (locked.length === 0)
        throw new NotFoundException({
          code: 'payout_account_required',
          message: 'This host has no payout account.',
        });
      const { availableMinor } = await hostBalance(tx, hostId);
      if (availableMinor <= 0)
        throw new ConflictException({ code: 'nothing_to_pay', message: 'Nothing is owed yet.' });
      const payout = await tx.payout.create({
        data: {
          hostId,
          amountMinor: availableMinor,
          status: 'SENT',
          reference,
          paidById: actor.adminId,
          paidAt: new Date(),
        },
        select: { id: true },
      });
      await tx.ledgerEntry.create({
        data: {
          payoutId: payout.id,
          account: 'HOST',
          accountId: hostId,
          direction: 'DEBIT',
          amountMinor: availableMinor,
          reason: 'HOST_PAYOUT',
        },
      });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'payout.send',
          entityType: 'payout',
          entityId: payout.id,
          metadata: { hostId, amountMinor: availableMinor, reference },
          ip: actor.ip,
        },
        tx,
      );
      return { id: payout.id, amountMinor: availableMinor };
    });
  }

  async setInstructions(actor: Actor, instructions: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: INSTRUCTIONS_KEY },
        create: { key: INSTRUCTIONS_KEY, value: instructions },
        update: { value: instructions },
      });
      // Where money is sent is the most sensitive switch here, so the new text is kept.
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'settings.payment_instructions',
          entityType: 'setting',
          metadata: { instructions },
          ip: actor.ip,
        },
        tx,
      );
    });
    return { ok: true as const };
  }
}
