/** Identify raster formats accepted as feedback attachments. */
export function detectImageType(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) return 'image/png';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

/** Read raster dimensions without decoding pixels. */
export function readImageDimensions(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const type = detectImageType(bytes);
  if (type === 'image/png' && bytes.length >= 33 &&
      view.getUint32(8) === 13 && view.getUint32(12) === 0x49484452) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (type === 'image/jpeg') {
    let offset = 2;
    while (offset < bytes.length && bytes[offset] === 0xff) {
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xda || marker === 0xd9 || offset + 2 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 8) break;
        return { width: view.getUint16(offset + 5), height: view.getUint16(offset + 3) };
      }
      offset += length;
    }
  }
  if (type === 'image/webp' && bytes.length >= 25 &&
      view.getUint32(4, true) === bytes.length - 8) {
    const chunk = view.getUint32(12);
    const chunkSize = view.getUint32(16, true);
    if (chunkSize + 20 > bytes.length) return null;
    if (chunk === 0x56503858 && chunkSize === 10) {
      return {
        width: 1 + (bytes[24] | bytes[25] << 8 | bytes[26] << 16),
        height: 1 + (bytes[27] | bytes[28] << 8 | bytes[29] << 16),
      };
    }
    if (chunk === 0x5650384c && chunkSize >= 5 && bytes[20] === 0x2f) {
      const dimensions = view.getUint32(21, true);
      return { width: (dimensions & 0x3fff) + 1, height: ((dimensions >>> 14) & 0x3fff) + 1 };
    }
    if (chunk === 0x56503820 && chunkSize >= 10 &&
        bytes[23] === 0x9d && bytes[24] === 1 && bytes[25] === 0x2a) {
      return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    }
  }
  return null;
}
