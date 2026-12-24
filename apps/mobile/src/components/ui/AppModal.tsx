import { Modal, type ModalProps } from 'react-native';

type AppModalProps = Omit<
  ModalProps,
  'statusBarTranslucent' | 'navigationBarTranslucent' | 'onRequestClose'
> & {
  /** Android's back button, so nobody gets stuck behind it. */
  onRequestClose: () => void;
};

/**
 * Every window over a screen. It covers the whole display, the system bars included: without that,
 * Android leaves strips of the page behind showing above and below it.
 */
export function AppModal(props: AppModalProps) {
  return <Modal statusBarTranslucent navigationBarTranslucent {...props} />;
}
