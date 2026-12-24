import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface ConfirmDialogProps {
  title: string;
  body: string;
  /** The words on the button that goes ahead. */
  action: string;
  /** The words on the way back, when "Cancel" would be unclear. */
  cancel?: string;
  /** The way back on top, as before something is deleted. */
  backFirst?: boolean;
  /** Nothing is lost by going ahead: the way back comes first and nothing is red. */
  friendly?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before something is done. Mount it only while it is asking. */
export function ConfirmDialog({
  title,
  body,
  action,
  cancel,
  friendly = false,
  backFirst = friendly,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const back = (
    <Button label={cancel ?? t('common.cancel')} variant="secondary" onPress={onCancel} />
  );
  return (
    <Dialog title={title} body={body} onClose={onCancel}>
      {backFirst ? back : null}
      <Button label={action} variant={friendly ? 'outlined' : 'dangerSoft'} onPress={onConfirm} />
      {backFirst ? null : back}
    </Dialog>
  );
}
