import { Stack } from "expo-router";

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{
        // Hem üstteki beyaz başlığı hem de alt sekmeleri tamamen öldürür
        headerShown: false,
        animation: "fade", // Geçişleri yumuşatır
      }}
    >
      {/* Sadece senin ana ekranını Stack içine alır */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}
