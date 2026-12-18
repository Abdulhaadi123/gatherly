import { useLocalSearchParams } from 'expo-router';
import { PostComposer } from '@/features/posts/PostComposer';

/** Write a post, for the activity feed or (with `circleId`) for a circle. */
export default function NewPostScreen() {
  const { circleId } = useLocalSearchParams<{ circleId?: string }>();
  return <PostComposer initialCircleId={circleId} />;
}
