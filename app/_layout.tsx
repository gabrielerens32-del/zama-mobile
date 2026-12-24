import {
    BeVietnamPro_400Regular,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    useFonts,
} from "@expo-google-fonts/be-vietnam-pro";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import PushRegistrar from "../components/PushRegistrar";
import { Brand } from "../constants/brand";
import { AuthProvider } from "../context/AuthContext";
import { FavoriteFoodProvider } from "../context/FavoriteFoodContext";
import { FoodProvider } from "../context/FoodContext";
import { FoodOrderProvider } from "../context/FoodOrderContext";
import { SellerWalletProvider } from "../context/SellerWalletContext";

// Keep the native splash screen up until fonts have loaded, so there's
// no flash of unstyled/system-font text on cold start.
SplashScreen.preventAutoHideAsync().catch(() => {
  // no-op: safe to ignore if it was already prevented
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
  });

  const [appIsReady, setAppIsReady] = useState(false);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      setAppIsReady(true);
    }
  }, [fontsLoaded, fontError]);

  const onLayoutRootView = useCallback(async () => {
    if (appIsReady) {
      await SplashScreen.hideAsync();
    }
  }, [appIsReady]);

  if (!appIsReady) {
    return null;
  }

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }} onLayout={onLayoutRootView}>
      <AuthProvider>
        <FoodProvider>
          <FavoriteFoodProvider>
            <FoodOrderProvider>
              <SellerWalletProvider>
                  <PushRegistrar />
                  <Stack
                    screenOptions={{
                      headerShown: false,
                    }}
                  >
                    <Stack.Screen name="splash" />
                    <Stack.Screen name="auth/login" />
                    <Stack.Screen name="auth/register" />
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="product/[id]" />
                    <Stack.Screen name="transaction/[id]" />
                    <Stack.Screen name="food/[id]" />
                    <Stack.Screen name="upload-food" />
                    <Stack.Screen name="food-orders" />
                    <Stack.Screen name="seller-food-orders" />
                    <Stack.Screen name="seller-wallet" />
                    <Stack.Screen name="food-chat/[orderId]" />
                    <Stack.Screen name="food-reviews/[id]" />
                    <Stack.Screen name="my-listings" />
                    <Stack.Screen name="edit-listing/[id]" />
                    <Stack.Screen name="looking-for" />
                    <Stack.Screen name="looking-for/[id]" />
                    <Stack.Screen name="admin/index" />
                    <Stack.Screen name="admin/users" />
                    <Stack.Screen name="admin/listings" />
                    <Stack.Screen name="admin/reports" />
                    <Stack.Screen name="admin/eft-review" />
                    <Stack.Screen name="admin/wallets" />
                    <Stack.Screen name="admin/inspections" />
                    <Stack.Screen name="admin/agents" />
                    <Stack.Screen name="legal/[doc]" />
                  </Stack>
              </SellerWalletProvider>
            </FoodOrderProvider>
          </FavoriteFoodProvider>
        </FoodProvider>
      </AuthProvider>
    </View>
  );
}