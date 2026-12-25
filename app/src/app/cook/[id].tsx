import { useLocalSearchParams } from 'expo-router';

import { CookScreen } from '../../screens/CookScreen';

/** /cook/7 → the steps of recipe 7, from where you were up to. */
export default function CookRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CookScreen recipeId={Number(id)} />;
}
