/**
 * Recherche insensible aux accents et à la casse, sans extension PostgreSQL :
 * « aicha » trouve « Aïcha », « eleve » trouve « Élève ».
 */
const ACCENTED = 'àâäáãåāçćčéèêëēęíìîïīñńóòôöõøōúùûüūýÿ';
// Même longueur, lettre par lettre : « é » → « e », « ø » → « o ».
const PLAIN = [...ACCENTED].map((char) => char === 'ø' ? 'o' : char.normalize('NFD')[0]).join('');

/** Expression SQL qui met une colonne en minuscules sans accents. */
export const foldSql = (column: string) => `translate(lower(${column}), '${ACCENTED}', '${PLAIN}')`;

/** Motif ILIKE pour un texte saisi : sans accents, avec %, _ et \ échappés. */
export function foldPattern(query: string) {
  const folded = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
  return `%${folded.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
