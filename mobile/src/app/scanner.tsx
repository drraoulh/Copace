import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { inputStyle } from '../components/Chips';
import { Page } from '../components/Page';
import { norm } from '../core/format';
import { readBagCode } from '../core/labels';
import { useRepo } from '../data/session';
import { Button, Notice, T } from '../ui/kit';

export default function Scan() {
  const repo = useRepo();
  const [permission, ask] = useCameraPermissions();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');
  const done = useRef(false);
  const show = (id: string, sac?: number) => {
    if (done.current) return;
    done.current = true;
    router.replace({ pathname: '/achat/[id]', params: { id, ...(sac ? { sac: String(sac) } : {}) } });
  };
  const missing = 'Cet achat n’est pas sur ce téléphone. Synchronisez, puis réessayez. Il peut aussi venir d’un autre secteur.';
  const scanned = (text: string) => {
    const code = readBagCode(text);
    const rec = repo.get(code?.id);
    if (!code) setProblem('Ce code n’est pas une étiquette COOPACE.');
    else if (rec?.type !== 'purchase' || !rec.data || rec.deleted) setProblem(missing);
    else show(rec.id, code.bag);
  };
  const search = () => {
    const rec = repo.list('purchase').find((p) => p.data && norm(p.data.recu) === norm(typed));
    if (rec) show(rec.id); else setProblem(missing);
  };
  return (
    <Page>
      {permission?.granted ? (
        <View style={{ height: 320, borderRadius: 12, overflow: 'hidden' }}>
          <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => scanned(data)} />
        </View>
      ) : permission && !permission.canAskAgain
        ? <Notice kind="warn" title="Appareil photo bloqué">Autorisez-le dans les réglages du téléphone, ou tapez le numéro du reçu.</Notice>
        : <Button icon="camera-outline" title="Scanner l’étiquette" onPress={() => void ask().catch(() => setProblem('L’appareil photo ne répond pas. Tapez le numéro du reçu.'))} />}
      {!!problem && <Notice kind="warn">{problem}</Notice>}
      <T kind="strong">Ou tapez le numéro du reçu</T>
      <TextInput style={inputStyle} accessibilityLabel="Numéro du reçu" autoCapitalize="characters" autoCorrect={false} value={typed} onChangeText={setTyped} onSubmitEditing={search} />
      <Button kind="secondary" icon="search-outline" title="Chercher" disabled={!typed.trim()} onPress={search} />
    </Page>
  );
}
