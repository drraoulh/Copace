import { useState } from 'react';
import { Image, KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../data/supabase';
import { useSession } from '../data/session';
import { Button, Notice, T } from '../ui/kit';
import { inputStyle } from '../components/Field';
import { C } from '../ui/theme';

export default function Login() {
  const { signIn, startDemo } = useSession();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'in' | 'demo' | null>(null);
  const [error, setError] = useState('');
  const run = async (kind: 'in' | 'demo', fn: () => Promise<void>) => {
    setBusy(kind);
    setError('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(null); }
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.white }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: insets.top + 24, gap: 16, width: '100%', maxWidth: 460, alignSelf: 'center' }}>
        <Image source={require('../../assets/logo.png')} style={{ width: 270, height: 62 }} resizeMode="contain" accessibilityLabel="COOPACE COOP-CA" />
        <T kind="h1" style={{ marginTop: 20 }}>Du producteur au lot, chaque kilo est suivi.</T>
        {supabase && (
          <>
            <TextInput style={inputStyle} value={email} onChangeText={setEmail} placeholder="Email" accessibilityLabel="Email" placeholderTextColor={C.muted} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
            <TextInput style={inputStyle} value={password} onChangeText={setPassword} placeholder="Mot de passe" accessibilityLabel="Mot de passe" placeholderTextColor={C.muted} secureTextEntry autoComplete="current-password" />
            <Button title="Se connecter" busy={busy === 'in'} disabled={!email || !password || !!busy} onPress={() => run('in', () => signIn(email, password))} />
          </>
        )}
        {!!error && <Notice kind="error">{error}</Notice>}
        <Button title="Essayer avec des données d’exemple" kind={supabase ? 'plain' : 'primary'} busy={busy === 'demo'} disabled={!!busy} onPress={() => run('demo', startDemo)} />
        {!supabase && <T kind="muted">La connexion des agents sera active quand le serveur sera installé.</T>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
