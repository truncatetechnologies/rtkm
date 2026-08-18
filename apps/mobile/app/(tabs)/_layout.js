import { useEffect } from "react";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C } from "../../lib/theme";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { requestAllPermissions } from "../../lib/permissions";
import { initAds, primeInterstitial } from "../../lib/ads";

export default function TabsLayout() {
  const insets = useSafeAreaInsets(); // bottom inset = OS nav-bar / gesture area (edge-to-edge on targetSdk 36)
  useEffect(() => {
    requestAllPermissions();            // camera / notifications / location up front
    initAds().then(primeInterstitial);  // start Google Mobile Ads + preload an interstitial (no-op in Expo Go)
  }, []);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.green,
        tabBarInactiveTintColor: C.faint,
        tabBarStyle: {
          position: "absolute",
          left: 0, right: 0, bottom: 0,
          height: 62 + insets.bottom,      // lift the bar above the OS back/home/recents buttons
          paddingTop: 6,
          paddingBottom: insets.bottom + 10,
          borderTopWidth: 1,
          borderTopColor: C.line,
          backgroundColor: C.white,
          elevation: 12,
          shadowColor: "#312E81",
          shadowOpacity: 0.06,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -2 },
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Calculator", tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="calculator-variant" size={size} color={color} /> }} />
      <Tabs.Screen name="fleet" options={{ title: "My Fleet", tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="truck" size={size} color={color} /> }} />
      {/* Server URL is baked in — no user-facing Settings tab. */}
      <Tabs.Screen name="settings" options={{ href: null }} />
    </Tabs>
  );
}
