import { File } from 'expo-file-system';

// Sur mobile, le fichier est lu et envoyé depuis le disque : une vidéo de 500 Mo n’est jamais chargée en mémoire.
export async function localFileSize(uri: string) {
  return new File(uri).size;
}

export async function putFile(uri: string, url: string, headers: Record<string, string>, onProgress?: (ratio: number) => void) {
  const result = await new File(uri).upload(url, {
    httpMethod: 'PUT',
    headers,
    onProgress: ({ bytesSent, totalBytes }) => { if (totalBytes > 0) onProgress?.(Math.min(1, bytesSent / totalBytes)); },
  });
  return result.status;
}
