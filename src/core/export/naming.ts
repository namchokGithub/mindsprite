import type { ExportSettings } from './export-settings';
/** Names are local download basenames; never ZIP paths or platform-reserved names. */
export function exportBasename(name: string): string {
  let value = Array.from(name, (character) =>
    character.charCodeAt(0) < 32 ? '_' : character,
  )
    .join('')
    .trim()
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/[. ]+$/g, '')
    .slice(0, 100);
  if (!value || value === '.' || value === '..') value = 'sprites';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value))
    value = `_${value}`;
  return value;
}
export function frameFilename(
  settings: Pick<ExportSettings, 'name' | 'startNumber' | 'digits'>,
  index: number,
): string {
  return `${exportBasename(settings.name)}_${String(settings.startNumber + index).padStart(settings.digits, '0')}.png`;
}
