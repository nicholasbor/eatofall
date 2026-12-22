import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { IsoDate } from '../logic/target';
import { todayIso } from '../logic/today';

/** Today's date. Updates when the app is reopened, so it's right the next morning. */
export function useToday(): IsoDate {
  const [today, setToday] = useState(() => todayIso());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(todayIso());
    });
    return () => subscription.remove();
  }, []);
  return today;
}
