import { downloadTextFile } from '@/utils/download';
import { publicUrl } from '@/utils/share';

const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const escapeIcs = (value: string) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (char) => `\\${char}`);

/** Fichier .ics : s’ouvre dans Google Agenda, Outlook ou le calendrier du téléphone. */
export function addLiveToCalendar(live: { id: string; title: string; description: string; startsAt: string; endsAt: string }) {
  const url = publicUrl(`/live/${live.id}`);
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kreya//Lives//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:live-${live.id}@kreya`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(live.startsAt)}`,
    `DTEND:${icsDate(live.endsAt)}`,
    `SUMMARY:${escapeIcs(live.title)}`,
    `DESCRIPTION:${escapeIcs(`${live.description}\n\nRejoindre : ${url}`)}`,
    `URL:${url}`,
    'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', `DESCRIPTION:${escapeIcs(live.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return downloadTextFile(`live-kreya.ics`, ics, 'text/calendar');
}
