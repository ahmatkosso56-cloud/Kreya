import { Platform, Share } from 'react-native';

/** Point-virgule : c’est le séparateur qu’Excel attend en français. */
const SEPARATOR = ';';

function cell(value: string | number) {
  const text = String(value);
  // Une cellule qui commence par = + - @ serait lue comme une formule par Excel.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(header: string[], rows: (string | number)[][]) {
  return [header, ...rows].map((row) => row.map(cell).join(SEPARATOR)).join('\r\n');
}

/** Web : télécharge le fichier. Téléphone : ouvre le partage avec le contenu du tableau. */
export async function exportCsv(fileName: string, csv: string) {
  if (Platform.OS === 'web') {
    // Le BOM permet à Excel de lire correctement les accents.
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: fileName, message: csv });
}
