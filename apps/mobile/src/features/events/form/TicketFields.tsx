import { type Href, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import {
  blankTicket,
  type EventDraft,
  MAX_TICKETS,
  MIN_PRICE_RUPEES,
  type TicketDraft,
} from '../logic';
import { PayoutForm } from '../PayoutForm';
import { usePayoutAccount } from '../queries';
import { ToggleCard } from './ToggleCard';

interface TicketFieldsProps {
  draft: EventDraft;
  patch: (changes: Partial<EventDraft>) => void;
}

/** Free or paid; when paid, up to five ticket options and where the money goes. */
export function TicketFields({ draft, patch }: TicketFieldsProps) {
  const { t } = useTranslation();
  const payout = usePayoutAccount();
  const paid = draft.tickets.length > 0;
  const change = (index: number, changes: Partial<TicketDraft>) =>
    patch({ tickets: draft.tickets.map((x, i) => (i === index ? { ...x, ...changes } : x)) });

  return (
    <>
      <ToggleCard
        checked={paid}
        onChange={(on) => patch({ tickets: on ? [blankTicket(t('events.create.standard'))] : [] })}
        title={t('events.create.paid')}
        body={t('events.create.paidHint')}
      />

      {draft.tickets.map((ticket, index) => (
        <View key={index} style={styles.ticket}>
          <TextField
            caps
            icon="ticket-outline"
            label={t('events.create.ticketLabel')}
            value={ticket.name}
            onChangeText={(name) => change(index, { name })}
            maxLength={40}
            hint={index === 0 ? t('events.create.ticketHint') : undefined}
          />
          <TextField
            caps
            icon="cash-outline"
            label={t('events.create.price', { price: MIN_PRICE_RUPEES })}
            placeholder={t('events.create.priceExample')}
            value={ticket.price}
            onChangeText={(price) => change(index, { price })}
            keyboardType="number-pad"
            maxLength={6}
            hint={t('events.create.priceHint')}
          />
          <TextField
            caps
            optional
            label={t('events.create.quantity')}
            placeholder={t('events.create.unlimited')}
            value={ticket.quantity}
            onChangeText={(quantity) => change(index, { quantity })}
            keyboardType="number-pad"
            maxLength={5}
          />
          {index > 0 ? (
            <Button
              variant="secondary"
              label={t('events.create.removeTicket')}
              onPress={() => patch({ tickets: draft.tickets.filter((_, i) => i !== index) })}
            />
          ) : null}
        </View>
      ))}

      {paid && draft.tickets.length < MAX_TICKETS ? (
        <View style={styles.more}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('events.create.moreTickets')}</AppText>
            <AppText variant="caption" color="textSecondary">
              {t('events.create.moreTicketsHint', { count: MAX_TICKETS - 1 })}
            </AppText>
          </View>
          <Button
            compact
            variant="tonal"
            icon="add"
            label={t('events.create.addTicket')}
            onPress={() => patch({ tickets: [...draft.tickets, blankTicket()] })}
          />
        </View>
      ) : null}

      {paid && payout.data ? (
        payout.data.account ? (
          <Card style={styles.payout}>
            <AppText>
              {t('events.payoutAccount.current', {
                title: payout.data.account.accountTitle,
                last4: payout.data.account.last4,
              })}
            </AppText>
            <Button
              variant="secondary"
              label={t('events.create.changePayout')}
              onPress={() => router.push('/payout-account' as Href)}
            />
          </Card>
        ) : (
          <View style={styles.ticket}>
            <Notice
              title={t('events.create.payoutTitle')}
              message={t('events.payoutAccount.intro')}
            />
            <PayoutForm />
          </View>
        )
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ticket: { gap: 12 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  payout: { gap: 10 },
});
