import { useLocalSearchParams } from 'expo-router';
import { ListingDetail } from '@/features/thrift/ListingDetail';

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ListingDetail listingId={id} />;
}
