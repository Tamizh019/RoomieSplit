import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Set up default notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const funnyNags = [
  "Your roommates are holding a board meeting about your unpaid splits. 💸 Settle up before they vote you off the island!",
  "Rumor has it someone owes money in RoomieSplit. We won't name names, but their name starts with 'Y' and ends with 'ou'! 👀",
  "Your roommate's wallet is weeping. Pay them back before they start charging interest in snacks! 🍕",
  "RoomieSplit Alert: Paying your debts has been scientifically proven to improve roommate karma. Tap to settle now! 🌟",
  "It's been 12 hours! Your roommate's patience level: 10%. Eviction warning is in drafts! 🚨",
  "Are you dodging your roommate or did you just lose your internet? They are eyeing your leftovers in the fridge! 🍰",
  "Friendly reminder: Money doesn't grow on trees, and neither does your roommate's patience. Time to click Settle Up! 💵",
  "A wise person once said, 'A roommate who pays on time is a roommate who gets the good parking spot.' Just saying! 🚗",
  "Your roommate is currently googling 'how to sell roommate's shoes to recover splits'. Save your shoes, settle now! 👟",
  "Clean ledger, clean conscience. Clear your splits so you can sleep peacefully tonight! 😴"
];

// Request permission for local notifications
export const requestNotificationPermissions = async () => {
  if (Platform.OS === 'web') return false;
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  return finalStatus === 'granted';
};

// Schedule recurring 12-hour funny notification if user has debts
export const scheduleDebtReminders = async (totalOwed: number) => {
  if (Platform.OS === 'web') return;

  // 1. Clear any existing scheduled reminders
  await Notifications.cancelAllScheduledNotificationsAsync();

  // 2. If the user doesn't owe anything, do nothing
  if (totalOwed <= 0) {
    console.log('User has no outstanding debt. Debt notifications canceled.');
    return;
  }

  // Request permissions first
  const hasPermission = await requestNotificationPermissions();
  if (!hasPermission) {
    console.warn('Notification permission not granted. Cannot schedule reminders.');
    return;
  }

  // 3. Schedule the 12-hour repeating notification
  const randomNag = funnyNags[Math.floor(Math.random() * funnyNags.length)];

  // For developer verification:
  // In production, trigger is 12 hours. We will schedule it to repeat every 12 hours.
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "RoomieSplit: Unpaid Bills! 💸",
      body: `You currently owe ₹${totalOwed.toFixed(2)} to your roommates. ${randomNag}`,
      sound: true,
      priority: Notifications.AndroidNotificationPriority.HIGH,
    },
    trigger: {
      seconds: 12 * 60 * 60, // 12 hours in seconds
      repeats: true,
    } as any,
  });

  console.log(`Successfully scheduled 12-hour debt nagging push notifications. Total owed: ₹${totalOwed}`);
};
