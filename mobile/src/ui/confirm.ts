import { Alert } from 'react-native';
export const confirm = (title: string, message: string, yes: string, destructive = false) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(title, message, [
      { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
      { text: yes, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }));
export const inform = (title: string, message: string) => Alert.alert(title, message);
