import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
export const Page = ({ children }: { children: ReactNode }) => (
  <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 20, width: '100%', maxWidth: 720, alignSelf: 'center' }}>{children}</ScrollView>
);
