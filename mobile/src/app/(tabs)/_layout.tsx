import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRepo } from '../../data/session';
import { Icon, isDraft, type IconName } from '../../ui/kit';
import { C } from '../../ui/theme';

const icon = (name: IconName) => ({ color, size }: { color: unknown; size: number }) => <Icon name={name} color={String(color)} size={size} />;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const waiting = useRepo().everything().filter((r) => r.status !== 'synced' || isDraft(r)).length;
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: C.green }, headerTintColor: C.white, tabBarActiveTintColor: C.green, tabBarInactiveTintColor: C.muted,
      sceneStyle: { backgroundColor: C.bg }, tabBarLabelStyle: { fontSize: 12, lineHeight: 16 }, tabBarStyle: { height: 62 + insets.bottom },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Accueil', headerShown: false, tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="producteurs" options={{ title: 'Producteurs', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="collecte" options={{ title: 'Collecte', tabBarIcon: icon('scale-outline') }} />
      <Tabs.Screen name="envoi" options={{ title: 'Envoi', tabBarIcon: icon('cloud-upload-outline'), tabBarBadge: waiting || undefined, tabBarBadgeStyle: { backgroundColor: C.yellow, color: C.greenDark } }} />
    </Tabs>
  );
}
