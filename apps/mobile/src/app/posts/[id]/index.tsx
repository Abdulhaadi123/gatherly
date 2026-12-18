import { useLocalSearchParams } from 'expo-router';
import { PostDetail } from '@/features/posts/PostDetail';

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PostDetail postId={id} />;
}
