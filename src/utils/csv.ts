import { downloadTextFile } from '@/utils/download';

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
export function exportCsv(fileName: string, csv: string) {
  // Le BOM permet à Excel de lire correctement les accents.
  return downloadTextFile(fileName, csv, 'text/csv', true);
}
