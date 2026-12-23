import { Platform, Share } from 'react-native';

/** Web : télécharge le fichier. Téléphone : ouvre le partage avec son contenu. */
export async function downloadTextFile(fileName: string, content: string, mimeType: string, withBom = false) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob(withBom ? ['\uFEFF', content] : [content], { type: `${mimeType};charset=utf-8` }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: fileName, message: content });
}
