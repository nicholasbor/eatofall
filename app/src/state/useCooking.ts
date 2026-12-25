import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import type { Cooking } from '../logic/cooking';
import { NOT_STARTED } from '../logic/cooking';
import { loadCooking, saveCooking } from '../storage/cookingStorage';
import { useAccount } from './AccountContext';

/**
 * A recipe's progress on this phone. `cooking` is null until it has loaded.
 * Loads again each time the screen is shown, so the recipe screen sees what
 * changed while cooking.
 */
export function useCooking(recipeId: number) {
  const { userId } = useAccount();
  const [cooking, setCooking] = useState<Cooking | null>(null);
  // The newest value, for two quick taps before the screen redraws
  const latest = useRef<Cooking>(NOT_STARTED);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      loadCooking(userId, recipeId)
        .catch(() => NOT_STARTED) // unreadable storage: start fresh rather than block cooking
        .then((loaded) => {
          if (!current) return;
          latest.current = loaded;
          setCooking(loaded);
        });
      return () => {
        current = false;
      };
    }, [userId, recipeId]),
  );

  const change = useCallback(
    (update: (now: Cooking) => Cooking) => {
      latest.current = update(latest.current);
      setCooking(latest.current);
      void saveCooking(userId, recipeId, latest.current);
    },
    [userId, recipeId],
  );

  /** Forgets the ticks and the step. The screen keeps what it shows, because it's about to close. */
  const forget = useCallback(() => {
    latest.current = NOT_STARTED;
    void saveCooking(userId, recipeId, null);
  }, [userId, recipeId]);

  return { cooking, change, forget };
}
