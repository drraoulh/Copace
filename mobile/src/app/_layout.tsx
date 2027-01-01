import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '../data/session';
import { Notice } from '../ui/kit';
import { C } from '../ui/theme';

function Screens() {
  const { ready, failure, profile } = useSession();
  if (failure) {
    return <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}><Notice kind="error" title="L'application ne peut pas ouvrir ses données">{failure}</Notice></View>;
  }
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator size="large" color={C.green} /></View>;
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: C.green }, headerTintColor: C.white, headerBackButtonDisplayMode: 'minimal',
      headerTitleStyle: { fontWeight: '600' }, contentStyle: { backgroundColor: C.bg },
    }}>
      <Stack.Screen name="+not-found" options={{ headerShown: false }} />
      <Stack.Protected guard={!profile}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!!profile}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="producteur/[id]" options={{ title: 'Producteur' }} />
        <Stack.Screen name="lot/[id]" options={{ title: 'Lot' }} />
        <Stack.Screen name="achat/[id]" options={{ title: 'Reçu' }} />
        <Stack.Screen name="journee" options={{ title: 'Ma journée' }} />
        <Stack.Screen name="apayer" options={{ title: 'Achats à payer' }} />
        <Stack.Screen name="inspections" options={{ title: 'Inspections internes' }} />
        <Stack.Screen name="inspection/[id]" options={{ title: 'Inspection' }} />
        <Stack.Screen name="magasin" options={{ title: 'Magasin' }} />
        <Stack.Screen name="scanner" options={{ title: 'Retrouver un sac' }} />
        <Stack.Screen name="formations" options={{ title: 'Formations' }} />
        <Stack.Screen name="enfants" options={{ title: 'Suivi des enfants' }} />
        <Stack.Screen name="form/[type]/[id]" options={{ title: '' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <Screens />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
