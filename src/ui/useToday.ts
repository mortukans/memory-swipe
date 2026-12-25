import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { msUntilTomorrow, startOfDay } from './day';

/** Local midnight of the current day (ms). Updates at midnight and when the app returns to the foreground. */
export function useToday(): number {
  const [today, setToday] = useState(() => startOfDay(new Date()));
  useEffect(() => {
    const check = () => setToday(startOfDay(new Date()));
    const timer = setTimeout(check, msUntilTomorrow(new Date()));
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [today]);
  return today;
}
