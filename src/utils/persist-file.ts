import { Directory, File, Paths } from 'expo-file-system';

function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '-').toLocaleLowerCase('en');
}

export function persistLocalFile(uri: string, name: string, bucket: 'covers' | 'products' | 'videos') {
  if (process.env.EXPO_OS === 'web' || uri.startsWith('data:')) return uri;

  const directory = new Directory(Paths.document, 'kreya-assets', bucket);
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });

  const source = new File(uri);
  const destination = new File(directory, `${Date.now()}-${safeFileName(name)}`);
  source.copy(destination);
  return destination.uri;
}
