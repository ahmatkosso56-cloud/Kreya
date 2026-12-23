async function readBlob(uri: string) {
  const response = await globalThis.fetch(uri);
  if (!response.ok) throw new Error('Le fichier local ne peut pas être lu.');
  return response.blob();
}

export async function localFileSize(uri: string) {
  return (await readBlob(uri)).size;
}

// XMLHttpRequest : fetch ne donne pas la progression d’un envoi dans le navigateur.
export async function putFile(uri: string, url: string, headers: Record<string, string>, onProgress?: (ratio: number) => void) {
  const blob = await readBlob(uri);
  return new Promise<number>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    Object.entries(headers).forEach(([name, value]) => request.setRequestHeader(name, value));
    request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress?.(event.loaded / event.total); };
    request.onload = () => resolve(request.status);
    request.onerror = () => reject(new Error('network'));
    request.onabort = () => reject(new Error('aborted'));
    request.send(blob);
  });
}
