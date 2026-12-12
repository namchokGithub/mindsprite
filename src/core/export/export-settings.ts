import type { SpriteAnimation } from '../models/animation';
import type { Frame } from '../models/frame';
import type { SourceAsset } from '../models/project';

export type ExportFormat =
  'png' | 'sheet' | 'gif' | 'zip' | 'json' | 'webp' | 'apng' | 'animated-webp';
export interface ExportSettings {
  format: ExportFormat;
  powerOfTwo: boolean;
  maxTextureSize: number;
  groupByActionDirection: boolean;
  layout: 'grid' | 'horizontal' | 'vertical';
  /** Zero means automatic. Cell dimensions are unscaled pixels. */
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  padding: number;
  spacing: number;
  scale: number;
  name: string;
  startNumber: number;
  digits: number;
  /** null preserves transparency; otherwise #RRGGBB. */
  background: string | null;
}
export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  format: 'sheet',
  powerOfTwo: false,
  maxTextureSize: 8192,
  groupByActionDirection: false,
  layout: 'grid',
  columns: 0,
  rows: 0,
  cellWidth: 0,
  cellHeight: 0,
  padding: 0,
  spacing: 0,
  scale: 1,
  name: 'sprites',
  startNumber: 0,
  digits: 3,
  background: null,
};
/** Conservative MVP work limits; separate from persistent storage accounting. */
export const MAX_EXPORT_FRAMES = 4096;
export const MAX_EXPORT_WORK_PIXELS = 128_000_000;
export const MAX_EXPORT_BYTES = 128_000_000;
export interface ExportRequest {
  frames: Frame[];
  assets: SourceAsset[];
  animation?: SpriteAnimation | null;
  animations?: SpriteAnimation[];
  settings: ExportSettings;
}
export interface ExportOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}
export interface ExportResult {
  blob: Blob;
  filename: string;
}
/** Adapters receive a stable project snapshot and own temporary resources only. */
export interface ExportAdapter {
  format: ExportFormat;
  export(
    request: ExportRequest,
    options?: ExportOptions,
  ): Promise<ExportResult>;
}
export function validateSettings(settings: ExportSettings): void {
  if (
    ![
      'png',
      'sheet',
      'gif',
      'zip',
      'json',
      'webp',
      'apng',
      'animated-webp',
    ].includes(settings.format)
  )
    throw new Error('Choose a supported export format.');
  if (
    typeof settings.powerOfTwo !== 'boolean' ||
    typeof settings.groupByActionDirection !== 'boolean'
  )
    throw new Error('Invalid texture options.');
  if (
    !Number.isInteger(settings.maxTextureSize) ||
    settings.maxTextureSize < 1 ||
    settings.maxTextureSize > 8192
  )
    throw new Error('Maximum texture size must be between 1 and 8192 pixels.');
  if (!['grid', 'horizontal', 'vertical'].includes(settings.layout))
    throw new Error('Choose a supported sheet layout.');
  if (settings.format === 'sheet' || settings.format === 'json')
    for (const [key, value] of Object.entries({
      columns: settings.columns,
      rows: settings.rows,
      cellWidth: settings.cellWidth,
      cellHeight: settings.cellHeight,
      padding: settings.padding,
      spacing: settings.spacing,
    }))
      if (!Number.isSafeInteger(value) || value < 0 || value > 8192)
        throw new Error(`${key} must be a whole number from 0 to 8192.`);
  if (
    !Number.isFinite(settings.scale) ||
    settings.scale < 0.125 ||
    settings.scale > 8
  )
    throw new Error('Export scale must be between 0.125 and 8.');
  if (
    !Number.isSafeInteger(settings.startNumber) ||
    settings.startNumber < 0 ||
    settings.startNumber > 999_999_999
  )
    throw new Error('Start number must be between 0 and 999999999.');
  if (
    !Number.isSafeInteger(settings.digits) ||
    settings.digits < 1 ||
    settings.digits > 9
  )
    throw new Error('Frame numbering digits must be between 1 and 9.');
  if (
    settings.background !== null &&
    !/^#[\da-f]{6}$/i.test(settings.background)
  )
    throw new Error('Choose a six-digit background color or transparency.');
  if (
    typeof settings.name !== 'string' ||
    !settings.name.trim() ||
    settings.name.length > 120
  )
    throw new Error('Export name must contain 1–120 characters.');
}
export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted)
    throw new DOMException('Export cancelled.', 'AbortError');
}
