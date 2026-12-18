import { useLocalSearchParams } from 'expo-router';
import { PlanDetail } from '@/features/plans/PlanDetail';

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PlanDetail planId={id} />;
}
