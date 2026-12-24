import { useLocalSearchParams } from 'expo-router';
import { ClipViewer } from '@/features/posts/ClipViewer';

export default function ClipScreen() {
  const { id, removable } = useLocalSearchParams<{ id: string; removable?: string }>();
  return <ClipViewer postId={id} removable={removable === '1'} />;
}
