const DAY = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** « Aujourd’hui », « Demain », « Samedi 28 décembre ». */
export function dayLabel(iso: string, now: number) {
  const days = Math.round((startOfDay(new Date(iso)) - startOfDay(new Date(now))) / DAY);
  if (days === 0) return 'Aujourd’hui';
  if (days === 1) return 'Demain';
  if (days === -1) return 'Hier';
  const label = new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return label.charAt(0).toLocaleUpperCase('fr') + label.slice(1);
}

export const whenLabel = (iso: string, now: number) => `${dayLabel(iso, now)} · ${formatTime(iso)}`;

export function dateBlock(iso: string) {
  const date = new Date(iso);
  return {
    day: String(date.getDate()),
    month: date.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '').toLocaleUpperCase('fr'),
  };
}

/** « dans 2 j 4 h », « dans 3 h 12 min », « dans 45 s ». */
export function countdownLabel(targetIso: string, now: number) {
  const left = Math.max(0, new Date(targetIso).getTime() - now);
  const minutes = Math.floor(left / 60_000);
  if (left < 60_000) return `${Math.ceil(left / 1000)} s`;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${String(minutes % 60).padStart(2, '0')} min`;
  return `${Math.floor(hours / 24)} j ${hours % 24} h`;
}

export const durationLabel = (minutes: number) => minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}`;
