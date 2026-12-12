import {
  archiveManifest,
  checkArchiveAbort,
  MAX_ARCHIVE_BYTES,
  MAX_MANIFEST_BYTES,
  parseManifest,
  type ArchiveOptions,
  type ProjectSnapshot,
} from './project-archive';
import { readBoundedZip, writeBoundedZip } from './zip';

export async function encodeProjectArchive(
  snapshot: ProjectSnapshot,
  options: ArchiveOptions = {},
): Promise<Blob> {
  checkArchiveAbort(options.signal);
  const manifest = archiveManifest(snapshot);
  const encoded = new TextEncoder().encode(JSON.stringify(manifest));
  if (encoded.byteLength > MAX_MANIFEST_BYTES)
    throw new Error('Project manifest exceeds the 8 MB safety limit.');
  const files: Record<string, Uint8Array> = { 'manifest.json': encoded };
  let total = encoded.byteLength;
  for (const [index, asset] of snapshot.assets.entries()) {
    checkArchiveAbort(options.signal);
    total += asset.blob.size;
    if (total > MAX_ARCHIVE_BYTES)
      throw new Error('Project archive exceeds the 256 MB safety limit.');
    files[`assets/source-${index}.bin`] = new Uint8Array(
      await asset.blob.arrayBuffer(),
    );
    options.onProgress?.(
      ((index + 1) / Math.max(1, snapshot.assets.length)) * 0.6,
    );
  }
  // A backup must satisfy the exact same validation as a restored archive.
  await parseManifest(manifest, new Map(Object.entries(files)), options);
  checkArchiveAbort(options.signal);
  const zip = writeBoundedZip(files);
  options.onProgress?.(1);
  return new Blob([new Uint8Array(zip)], { type: 'application/x-mindsprite' });
}
export async function decodeProjectArchive(
  blob: Blob,
  options: ArchiveOptions = {},
): Promise<ProjectSnapshot> {
  checkArchiveAbort(options.signal);
  if (blob.size > MAX_ARCHIVE_BYTES)
    throw new Error('Project archive must be 256 MB or less.');
  const files = readBoundedZip(
    new Uint8Array(await blob.arrayBuffer()),
    options,
  );
  const manifest = files.get('manifest.json');
  if (!manifest || manifest.length > MAX_MANIFEST_BYTES)
    throw new Error('Project manifest is missing or too large.');
  const value: unknown = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(manifest),
  );
  const snapshot = await parseManifest(value, files, options);
  options.onProgress?.(1);
  return snapshot;
}
