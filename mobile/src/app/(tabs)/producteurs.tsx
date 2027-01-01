import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { ProducerList } from '../../components/ProducerPicker';
import { createNew, openRecord } from '../../data/links';
import { Button } from '../../ui/kit';

export default function Producers() {
  const { filtre } = useLocalSearchParams<{ filtre?: string }>();
  return (
    <View style={{ flex: 1 }}>
      <ProducerList key={filtre} filter={filtre} filters onPick={openRecord} />
      <View style={{ position: 'absolute', bottom: 16, right: 16 }}>
        <Button title="Nouveau producteur" icon="add" onPress={() => createNew('producer')} />
      </View>
    </View>
  );
}
