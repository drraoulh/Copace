import { useState } from 'react';
import { TextInput } from 'react-native';
import { changePassword } from '../data/supabase';
import { Button, Notice, T } from '../ui/kit';
import { C } from '../ui/theme';
import { inputStyle } from './Field';

export function Password({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [old, setOld] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const save = async () => {
    setBusy(true); setError('');
    try { await changePassword(email, old, next); setDone(true); setOpen(false); setOld(''); setNext(''); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  if (!open) return <>{done && <Notice kind="info">Votre mot de passe a été changé.</Notice>}<Button kind="secondary" title="Changer mon mot de passe" onPress={() => { setDone(false); setOpen(true); }} /></>;
  const field = (label: string, value: string, set: (v: string) => void, auto: 'current-password' | 'new-password') => (
    <TextInput style={inputStyle} secureTextEntry value={value} onChangeText={set} placeholder={label} accessibilityLabel={label} placeholderTextColor={C.muted} autoComplete={auto} />
  );
  return (
    <>
      {field('Mot de passe actuel', old, setOld, 'current-password')}
      {field('Nouveau mot de passe', next, setNext, 'new-password')}
      <T kind="muted">Au moins 10 caractères. Il faut du réseau.</T>
      {!!error && <Notice kind="error">{error}</Notice>}
      <Button title="Changer" busy={busy} disabled={!old || next.length < 10} onPress={() => void save()} />
      <Button kind="plain" title="Annuler" onPress={() => { setOpen(false); setOld(''); setNext(''); setError(''); }} />
    </>
  );
}
