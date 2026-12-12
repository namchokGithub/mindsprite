import { Inflate, zipSync } from 'fflate';
import {
  MAX_ARCHIVE_BYTES,
  MAX_ARCHIVE_ENTRIES,
  MAX_MANIFEST_BYTES,
  checkArchiveAbort,
  type ArchiveOptions,
} from './project-archive';

const decoder = new TextDecoder('utf-8', { fatal: true });
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]!;
  return (crc ^ 0xffffffff) >>> 0;
}
interface Entry {
  name: string;
  size: number;
  compressed: number;
  method: number;
  crc: number;
  start: number;
  end: number;
}

/** Validate both ZIP directories before decoding. Never allocate from ZIP sizes. */
export function readBoundedZip(
  bytes: Uint8Array,
  options: ArchiveOptions = {},
): Map<string, Uint8Array> {
  checkArchiveAbort(options.signal);
  if (bytes.byteLength < 22 || bytes.byteLength > MAX_ARCHIVE_BYTES)
    throw new Error('Project archive must be 256 MB or less.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const need = (offset: number, size: number) => {
    if (offset < 0 || offset + size > bytes.length)
      throw new Error('Truncated ZIP archive.');
  };
  const u16 = (offset: number) => {
    need(offset, 2);
    return view.getUint16(offset, true);
  };
  const u32 = (offset: number) => {
    need(offset, 4);
    return view.getUint32(offset, true);
  };
  let end = -1;
  for (let p = bytes.length - 22; p >= Math.max(0, bytes.length - 65557); p--) {
    if (u32(p) === 0x06054b50 && p + 22 + u16(p + 20) === bytes.length) {
      end = p;
      break;
    }
  }
  if (end < 0 || u16(end + 4) || u16(end + 6))
    throw new Error('Invalid or multi-disk ZIP archive.');
  const count = u16(end + 10);
  const centralSize = u32(end + 12);
  const centralStart = u32(end + 16);
  if (
    !count ||
    count > MAX_ARCHIVE_ENTRIES ||
    u16(end + 8) !== count ||
    centralStart + centralSize !== end
  )
    throw new Error('Invalid ZIP directory or too many archive files.');
  const entries: Entry[] = [];
  const names = new Set<string>();
  let expanded = 0;
  let cursor = centralStart;
  for (let index = 0; index < count; index++) {
    need(cursor, 46);
    if (u32(cursor) !== 0x02014b50 || u16(cursor + 6) > 20 || u16(cursor + 34))
      throw new Error('Unsupported ZIP version or directory.');
    const flags = u16(cursor + 8);
    const method = u16(cursor + 10);
    if ((flags & ~0x800) !== 0 || (method !== 0 && method !== 8))
      throw new Error(
        'Encrypted, descriptor, ZIP64 or unsupported compressed archives are not accepted.',
      );
    const crc = u32(cursor + 16);
    const compressed = u32(cursor + 20);
    const size = u32(cursor + 24);
    const nameLength = u16(cursor + 28);
    const extraLength = u16(cursor + 30);
    const commentLength = u16(cursor + 32);
    need(cursor + 46, nameLength + extraLength + commentLength);
    const name = decoder.decode(
      bytes.subarray(cursor + 46, cursor + 46 + nameLength),
    );
    if (
      !(name === 'manifest.json' || /^assets\/source-\d+\.bin$/.test(name)) ||
      names.has(name)
    )
      throw new Error('Unsafe, duplicate or unexpected archive path.');
    names.add(name);
    const checkExtra = (offset: number, length: number) => {
      const limit = offset + length;
      while (offset < limit) {
        need(offset, 4);
        const type = u16(offset);
        const length = u16(offset + 2);
        offset += 4;
        if (type === 1 || offset + length > limit)
          throw new Error('Invalid or ZIP64 extra field.');
        offset += length;
      }
    };
    checkExtra(cursor + 46 + nameLength, extraLength);
    const limit = name === 'manifest.json' ? MAX_MANIFEST_BYTES : 50_000_000;
    expanded += size;
    if (
      !size ||
      size > limit ||
      compressed > MAX_ARCHIVE_BYTES ||
      expanded > MAX_ARCHIVE_BYTES
    )
      throw new Error('Archive expanded size exceeds its safety limit.');
    if (method === 0 && compressed !== size)
      throw new Error('Stored archive sizes do not match.');
    const local = u32(cursor + 42);
    need(local, 30);
    if (
      u32(local) !== 0x04034b50 ||
      u16(local + 4) > 20 ||
      u16(local + 6) !== flags ||
      u16(local + 8) !== method ||
      u32(local + 14) !== crc ||
      u32(local + 18) !== compressed ||
      u32(local + 22) !== size
    )
      throw new Error('ZIP local and central records do not match.');
    const localNameLength = u16(local + 26);
    const localExtraLength = u16(local + 28);
    need(local + 30, localNameLength + localExtraLength);
    if (
      decoder.decode(
        bytes.subarray(local + 30, local + 30 + localNameLength),
      ) !== name
    )
      throw new Error('ZIP paths do not match.');
    checkExtra(local + 30 + localNameLength, localExtraLength);
    const start = local + 30 + localNameLength + localExtraLength;
    const dataEnd = start + compressed;
    if (dataEnd > centralStart)
      throw new Error('ZIP source overlaps its directory.');
    entries.push({ name, size, compressed, method, crc, start, end: dataEnd });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  if (cursor !== end || !names.has('manifest.json'))
    throw new Error('Invalid ZIP central directory.');
  // Reject overlapping/hidden local files and preambles, not just unsafe names.
  // Local offsets are read independently so extra-field lengths cannot influence this check.
  let expected = 0;
  const localRanges: { start: number; end: number }[] = [];
  cursor = centralStart;
  for (const entry of entries) {
    localRanges.push({ start: u32(cursor + 42), end: entry.end });
    cursor += 46 + u16(cursor + 28) + u16(cursor + 30) + u16(cursor + 32);
  }
  for (const range of localRanges.sort((a, b) => a.start - b.start)) {
    if (range.start !== expected)
      throw new Error('Overlapping or hidden ZIP entries.');
    expected = range.end;
  }
  if (expected !== centralStart)
    throw new Error('Unexpected ZIP data before directory.');
  const files = new Map<string, Uint8Array>();
  for (const [index, entry] of entries.entries()) {
    checkArchiveAbort(options.signal);
    const input = bytes.subarray(entry.start, entry.end);
    let output: Uint8Array;
    if (entry.method === 0) output = input;
    else {
      const chunks: Uint8Array[] = [];
      let total = 0;
      const inflate = new Inflate((chunk) => {
        total += chunk.length;
        if (total > entry.size || total > MAX_ARCHIVE_BYTES)
          throw new Error('Archive expands beyond its declared size.');
        chunks.push(chunk);
      });
      // Small chunks bound temporary inflation even when a malicious size lies.
      for (let offset = 0; offset < input.length; offset += 512)
        inflate.push(
          input.subarray(offset, offset + 512),
          offset + 512 >= input.length,
        );
      if (total !== entry.size)
        throw new Error('Decompressed archive size does not match.');
      output = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        output.set(chunk, offset);
        offset += chunk.length;
      }
    }
    if (output.length !== entry.size || crc32(output) !== entry.crc)
      throw new Error('Archive checksum or size does not match.');
    files.set(entry.name, output);
    options.onProgress?.(((index + 1) / entries.length) * 0.7);
  }
  return files;
}
export function writeBoundedZip(files: Record<string, Uint8Array>): Uint8Array {
  const total = Object.values(files).reduce(
    (sum, file) => sum + file.length,
    0,
  );
  if (
    total > MAX_ARCHIVE_BYTES ||
    Object.keys(files).length > MAX_ARCHIVE_ENTRIES
  )
    throw new Error('Project archive exceeds the 256 MB safety limit.');
  const result = zipSync(files, { level: 0 });
  if (result.length > MAX_ARCHIVE_BYTES)
    throw new Error('Project archive exceeds the 256 MB safety limit.');
  return result;
}
