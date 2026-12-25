import { useLocalSearchParams } from 'expo-router';

import { RecipeScreen } from '../../screens/RecipeScreen';

/** /recipe/7 → the recipe with id 7; /recipe/7?servings=4 → with amounts for 4. */
export default function RecipeRoute() {
  const { id, servings } = useLocalSearchParams<{ id: string; servings?: string }>();
  return <RecipeScreen recipeId={Number(id)} initialServings={servings ? Number(servings) : undefined} />;
}
