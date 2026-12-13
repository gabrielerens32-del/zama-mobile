import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { httpsCallable } from "firebase/functions";
import { Platform } from "react-native";

import { functions } from "./firebase";

// Show notifications that arrive while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let registeredToken: string | null = null;

// Asks for permission, gets this phone's push token and tells the server who
// it belongs to. Returns null whenever push is not possible (a simulator,
// permission refused, or the app has no EAS project id yet). That is normal
// and never an error: in-app notifications still work.
export async function registerForPushNotifications(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Zama",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted") {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== "granted") return null;

    // Expo needs the project's EAS id to issue a token. Run `eas init` once to create it.
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn("Push notifications are off: add an EAS project id (run `eas init`).");
      return null;
    }

    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await httpsCallable(functions, "registerPushToken")({
      token,
      platform: Platform.OS === "ios" ? "ios" : "android",
    });
    registeredToken = token;
    return token;
  } catch (error) {
    console.warn("Could not set up push notifications", error);
    return null;
  }
}

// Called while still signed in, so a phone stops receiving the previous
// person's notifications once they sign out.
export async function unregisterPushNotifications(): Promise<void> {
  if (!registeredToken) return;
  try {
    await httpsCallable(functions, "unregisterPushToken")({ token: registeredToken });
  } catch {
    // Best effort: the server also forgets a token the first time it bounces.
  } finally {
    registeredToken = null;
  }
}
