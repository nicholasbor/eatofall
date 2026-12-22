import { useLocalSearchParams } from 'expo-router';

import { RecipeScreen } from '../../screens/RecipeScreen';

/** /recipe/7 → the recipe with id 7. */
export default function RecipeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecipeScreen recipeId={Number(id)} />;
}
