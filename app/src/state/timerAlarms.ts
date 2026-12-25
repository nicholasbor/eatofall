// Asks Android to go off when each timer ends, even if the app is closed.
// The only file that uses expo-notifications.
//
// Notifications allowed: Android shows a notification with the sound, at the
// phone's alarm volume. With the app open, "Time's up" shows as well.
// Refused: Android only plays the sound, only while the app is open, and at
// the ring volume, so a phone on silent stays silent. The app vibrates itself.

import * as Notifications from 'expo-notifications';

import type { Timer } from '../logic/timers';
import { clearSavedTimers, rememberAsked, wasAskedForNotifications } from '../storage/timerStorage';

// Android fixes a channel's sound the first time it's made. To change the
// sound later, change this id too.
const CHANNEL = 'cooking-timers-v1';
const SOUND = 'timer_done.wav'; // copied into the app by the plugin in app.json
/** Wait, buzz, wait, buzz… in milliseconds. */
export const VIBRATION = [0, 500, 250, 500, 250, 500];

/** Runs once, when the app starts. */
export function setUpAlarms(): void {
  Notifications.setNotificationHandler({
    // Asked each time an alarm goes off while the app is open. With both
    // "show" answers false, Android skips the notification and plays the sound.
    handleNotification: async () => {
      const allowed = await notificationsAllowed().catch(() => false);
      return { shouldShowBanner: allowed, shouldShowList: allowed, shouldPlaySound: true, shouldSetBadge: false };
    },
  });
  inOrder(() =>
    Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Cooking timers',
      importance: Notifications.AndroidImportance.MAX,
      sound: SOUND,
      vibrationPattern: VIBRATION,
      enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      // Uses the phone's alarm volume, like the Clock app
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
    }),
  );
}

// One at a time, in order: a quick pause after a start must not cancel an
// alarm before it's been set. A failure never stops the timer inside the app.
let last: Promise<unknown> = Promise.resolve();
function inOrder(work: () => Promise<unknown>): Promise<unknown> {
  last = last.then(work).catch((error) => console.warn('Timer alarm failed', error));
  return last;
}

/** Sets this timer's alarm to its end time, replacing any alarm it had. A paused timer has none. */
export function setAlarm(timer: Timer): void {
  cancelAlarm(timer.id);
  const { ends_at } = timer;
  if (ends_at === null || ends_at <= Date.now()) return;
  inOrder(() =>
    Notifications.scheduleNotificationAsync({
      identifier: timer.id,
      content: { title: 'Time’s up', body: `${timer.name}. ${timer.recipe.name}`, sound: SOUND },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: ends_at,
        channelId: CHANNEL,
        delivery: 'alarmClock', // Samsung may delay other kinds to save battery
      },
    }),
  );
}

/** Cancels a timer's alarm, and takes its notification away if it has already gone off. */
export function cancelAlarm(id: string): void {
  inOrder(async () => {
    await Notifications.cancelScheduledNotificationAsync(id);
    await Notifications.dismissNotificationAsync(id);
  });
}

/** Whether Android lets the app show notifications. */
export async function notificationsAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks the first time only. Returns whether notifications are allowed. */
export async function askForNotifications(): Promise<boolean> {
  if (await notificationsAllowed()) return true;
  if (await wasAskedForNotifications()) return false;
  await inOrder(rememberAsked);
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Signing out: no timers, no alarms, nothing left in the notification list. */
export async function clearTimers(): Promise<void> {
  await inOrder(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
  });
  await clearSavedTimers();
}
