export const MAX_IMAGE_FILE_BYTES = 50_000_000;
export const MAX_IMAGE_DIMENSION = 8192;
export const MAX_IMAGE_PIXELS = 67_108_864;
export interface ImageHeader {
  type: 'image/png' | 'image/jpeg' | 'image/webp';
  width: number;
  height: number;
}

export function validateImageDimensions(width: number, height: number): void {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_IMAGE_DIMENSION ||
    height > MAX_IMAGE_DIMENSION ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new Error(
      'Image dimensions must be 1–8192 px per side and no more than 67,108,864 pixels.',
    );
  }
}

/** Inspect bounded headers before asking the browser to allocate decoded pixels. */
export async function inspectImageBlob(blob: Blob): Promise<ImageHeader> {
  if (blob.size === 0 || blob.size > MAX_IMAGE_FILE_BYTES)
    throw new Error('Choose a non-empty image of 50 MB or less.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const malformed = (): never => {
    throw new Error('Image header is damaged or truncated.');
  };
  const need = (offset: number, count: number) => {
    if (offset < 0 || offset + count > bytes.length) malformed();
  };
  const u16 = (offset: number, little = false) => {
    need(offset, 2);
    return view.getUint16(offset, little);
  };
  const u32 = (offset: number, little = false) => {
    need(offset, 4);
    return view.getUint32(offset, little);
  };
  const u24 = (offset: number) => {
    need(offset, 3);
    return (
      view.getUint8(offset) +
      (view.getUint8(offset + 1) << 8) +
      (view.getUint8(offset + 2) << 16)
    );
  };
  const tag = (offset: number) => {
    need(offset, 4);
    return String.fromCharCode(...bytes.subarray(offset, offset + 4));
  };
  let header: ImageHeader | undefined;

  if (
    [137, 80, 78, 71, 13, 10, 26, 10].every(
      (value, index) => bytes[index] === value,
    )
  ) {
    if (u32(8) !== 13 || tag(12) !== 'IHDR') malformed();
    header = { type: 'image/png', width: u32(16), height: u32(20) };
    validateImageDimensions(header.width, header.height);
    let ended = false;
    for (let offset = 8; offset < bytes.length;) {
      const size = u32(offset);
      const kind = tag(offset + 4);
      need(offset, size + 12);
      if (kind === 'acTL')
        throw new Error(
          'Animated PNG is not supported yet. Import a static PNG.',
        );
      offset += size + 12;
      if (kind === 'IEND') {
        ended = true;
        break;
      }
    }
    if (!ended) malformed();
  } else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    let offset = 2;
    while (offset < bytes.length) {
      if (bytes[offset++] !== 255) malformed();
      while (bytes[offset] === 255) offset++;
      const marker = bytes[offset++];
      if (marker === undefined || marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const size = u16(offset);
      if (size < 2) malformed();
      need(offset, size);
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker)
      ) {
        if (size < 8) malformed();
        header = {
          type: 'image/jpeg',
          width: u16(offset + 5),
          height: u16(offset + 3),
        };
        break;
      }
      offset += size;
    }
    if (!header) malformed();
  } else if (bytes.length >= 12 && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    if (u32(4, true) + 8 !== bytes.length) malformed();
    for (let offset = 12; offset < bytes.length;) {
      const kind = tag(offset);
      const size = u32(offset + 4, true);
      const data = offset + 8;
      need(data, size + (size % 2));
      if (kind === 'ANIM' || kind === 'ANMF')
        throw new Error(
          'Animated WebP is not supported yet. Import a static WebP.',
        );
      let dimensions: { width: number; height: number } | undefined;
      if (kind === 'VP8X') {
        if (size !== 10) malformed();
        if ((view.getUint8(data) & 2) !== 0)
          throw new Error(
            'Animated WebP is not supported yet. Import a static WebP.',
          );
        dimensions = { width: u24(data + 4) + 1, height: u24(data + 7) + 1 };
      } else if (kind === 'VP8 ') {
        if (
          size < 10 ||
          bytes[data + 3] !== 157 ||
          bytes[data + 4] !== 1 ||
          bytes[data + 5] !== 42
        )
          malformed();
        dimensions = {
          width: u16(data + 6, true) & 0x3fff,
          height: u16(data + 8, true) & 0x3fff,
        };
      } else if (kind === 'VP8L') {
        if (size < 5 || bytes[data] !== 47) malformed();
        const packed = u32(data + 1, true);
        dimensions = {
          width: (packed & 0x3fff) + 1,
          height: ((packed >>> 14) & 0x3fff) + 1,
        };
      }
      if (dimensions) {
        validateImageDimensions(dimensions.width, dimensions.height);
        if (
          header &&
          (header.width !== dimensions.width ||
            header.height !== dimensions.height)
        )
          malformed();
        header = { type: 'image/webp', ...dimensions };
      }
      offset = data + size + (size % 2);
    }
    if (!header) malformed();
  } else {
    throw new Error('Only static PNG, JPEG, and WebP images are supported.');
  }

  if (!header) return malformed();
  validateImageDimensions(header.width, header.height);
  if (blob.type && blob.type !== header.type)
    throw new Error('The file type does not match its image signature.');
  return header;
}
