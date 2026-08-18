import { Stack } from "expo-router";
import { KeyboardProvider } from "react-native-keyboard-controller";

export default function RootLayout() {
  return (
    <KeyboardProvider>
      <Stack screenOptions={{ headerStyle: { backgroundColor: "#0b7a3b" }, headerTintColor: "#fff" }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="pump/[id]" options={{ title: "Pump details" }} />
      </Stack>
    </KeyboardProvider>
  );
}
