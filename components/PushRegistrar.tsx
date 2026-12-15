import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";

import { useAuth } from "../context/AuthContext";
import { registerForPushNotifications } from "../lib/pushNotifications";

// Renders nothing. While someone is signed in it registers their phone for push
// notifications and opens the right screen when a notification is tapped.
export default function PushRegistrar() {
  const router = useRouter();
  const { user } = useAuth();
  const lastResponse = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (user?.uid && !user.isAnonymous) registerForPushNotifications();
  }, [user?.uid]);

  useEffect(() => {
    const route = lastResponse?.notification.request.content.data?.route;
    // Only ever open a screen inside the app.
    if (user && !user.isAnonymous && typeof route === "string" && route.startsWith("/") && !route.startsWith("//")) {
      router.push(route as any);
    }
  }, [lastResponse, user, router]);

  return null;
}
