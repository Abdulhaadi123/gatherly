import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { sayError } from '@/lib/say';
import { useCancelPlan } from './queries';

interface DeletePlanProps {
  planId: string;
  onDeleted?: () => void;
  onClose: () => void;
}

/** Asks before my plan goes. Mount it while it is asking. */
export function DeletePlan({ planId, onDeleted, onClose }: DeletePlanProps) {
  const { t } = useTranslation();
  const remove = useCancelPlan();
  return (
    <ConfirmDialog
      backFirst
      title={t('plans.deleteTitle')}
      body={t('plans.deleteBody')}
      action={t('common.delete')}
      onCancel={onClose}
      onConfirm={() => {
        onClose();
        remove.mutateAsync(planId).then(onDeleted, sayError);
      }}
    />
  );
}
