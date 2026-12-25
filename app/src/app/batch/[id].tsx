import { useLocalSearchParams } from 'expo-router';

import { BatchCookScreen } from '../../screens/BatchCookScreen';

/** /batch/7 → batch cook the recipe with id 7. */
export default function BatchCookRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BatchCookScreen recipeId={Number(id)} />;
}
