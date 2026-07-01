/**
 * notifications.ts
 * Service for scheduling and managing local birthday notifications.
 * Uses expo-notifications to trigger alerts on the birthday day (and optionally before).
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { BirthdayContact } from './database';

// Configure how notifications appear when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Requests notification permissions from the OS.
 * Returns true if granted.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('birthdays', {
      name: 'Birthday Reminders',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#A855F7',
      sound: 'default',
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === 'granted') return true;

  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

/**
 * Schedules a yearly repeating birthday notification for a contact.
 * Returns the notification identifier string.
 */
export async function scheduleBirthdayNotification(
  contact: BirthdayContact
): Promise<string | null> {
  try {
    const granted = await requestNotificationPermission();
    if (!granted) return null;

    const bday = new Date(contact.birthday);
    const notifyDate = new Date(
      new Date().getFullYear(),
      bday.getMonth(),
      bday.getDate() - contact.notifyDaysBefore,
      9, // 9:00 AM
      0,
      0
    );

    // If the date already passed this year, schedule for next year
    if (notifyDate <= new Date()) {
      notifyDate.setFullYear(notifyDate.getFullYear() + 1);
    }

    const title =
      contact.notifyDaysBefore === 0
        ? `🎂 It's ${contact.name}'s Birthday!`
        : `🎁 ${contact.name}'s Birthday in ${contact.notifyDaysBefore} day${contact.notifyDaysBefore > 1 ? 's' : ''}!`;

    const body =
      contact.notifyDaysBefore === 0
        ? `Today is ${contact.name}'s special day! Don't forget to wish them!`
        : `Plan ahead — ${contact.name}'s birthday is coming up soon!`;

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data: { contactId: contact.id, type: 'birthday' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.YEARLY,
        month: notifyDate.getMonth() + 1,
        day: notifyDate.getDate(),
        hour: 9,
        minute: 0,
      },
    });

    return id;
  } catch (error) {
    console.error('Failed to schedule notification:', error);
    return null;
  }
}

/**
 * Cancels a previously scheduled notification by its ID.
 */
export async function cancelBirthdayNotification(notificationId: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (error) {
    console.error('Failed to cancel notification:', error);
  }
}

/**
 * Cancels ALL scheduled notifications (used on full reset).
 */
export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/**
 * Returns human-readable countdown string for a birthday.
 * e.g., "Today! 🎉", "Tomorrow!", "in 5 days"
 */
export function getBirthdayCountdown(birthdayISO: string): { label: string; days: number } {
  const today = new Date();
  const bday = new Date(birthdayISO);
  const nextBday = new Date(today.getFullYear(), bday.getMonth(), bday.getDate());

  if (nextBday < today) nextBday.setFullYear(today.getFullYear() + 1);

  const diffMs = nextBday.getTime() - today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return { label: "Today! 🎉", days: 0 };
  if (diffDays === 1) return { label: "Tomorrow! 🎁", days: 1 };
  return { label: `in ${diffDays} days`, days: diffDays };
}

/**
 * Returns the age a person will turn on their next birthday.
 */
export function getUpcomingAge(birthdayISO: string): number {
  const today = new Date();
  const bday = new Date(birthdayISO);
  const age = today.getFullYear() - bday.getFullYear();
  const hasBirthdayPassedThisYear =
    today.getMonth() > bday.getMonth() ||
    (today.getMonth() === bday.getMonth() && today.getDate() >= bday.getDate());
  return hasBirthdayPassedThisYear ? age + 1 : age;
}
