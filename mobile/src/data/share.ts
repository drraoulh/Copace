import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

export async function shareFile(name: string, content: string, mimeType: string) {
  // Dossier vidé à chaque partage : les données des producteurs ne traînent pas hors de la base chiffrée.
  const dir = new Directory(Paths.cache, 'partage');
  if (dir.exists) dir.delete();
  dir.create();
  const file = new File(dir, name);
  file.create();
  file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
}
export const shareText = async (message: string) => { await Share.share({ message }); };
