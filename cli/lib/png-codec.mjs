import zlib from 'node:zlib';

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// Precompute IEEE 802.3 CRC32 table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function readPngChunks(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature');
  }
  const chunks = [];
  let offset = 8;
  while (offset < buffer.length) {
    if (offset + 12 > buffer.length) {
      throw new Error(`Truncated PNG chunk at offset ${offset}`);
    }
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) {
      throw new Error(`Chunk ${type} exceeds buffer bounds`);
    }
    const data = Buffer.from(buffer.subarray(dataStart, dataEnd));
    const storedCrc = buffer.readUInt32BE(dataEnd);
    const calcCrc = crc32(buffer.subarray(offset + 4, dataEnd));
    if (storedCrc !== calcCrc) {
      throw new Error(`CRC mismatch in PNG chunk ${type} (stored=${storedCrc.toString(16)}, calc=${calcCrc.toString(16)})`);
    }
    chunks.push({ type, data });
    offset = dataEnd + 4;
    if (type === 'IEND') break;
  }
  if (!chunks.length || chunks[chunks.length - 1].type !== 'IEND') {
    throw new Error('PNG missing terminal IEND chunk');
  }
  return chunks;
}

export function writePngChunks(chunks) {
  const parts = [PNG_SIG];
  for (const { type, data } of chunks) {
    const typeBuf = Buffer.from(type, 'ascii');
    if (typeBuf.length !== 4) throw new Error(`Invalid PNG chunk type: ${type}`);
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    parts.push(lenBuf, typeBuf, data, crcBuf);
  }
  return Buffer.concat(parts);
}

export function makeTextChunk(keyword, text) {
  const keyBuf = Buffer.from(keyword, 'latin1');
  const textBuf = Buffer.from(text, 'utf8');
  return {
    type: 'tEXt',
    data: Buffer.concat([keyBuf, Buffer.from([0]), textBuf]),
  };
}

export function extractCardPayloadsFromPng(buffer) {
  const chunks = readPngChunks(buffer);
  const payloads = {};
  for (const chunk of chunks) {
    if (chunk.type === 'tEXt') {
      const nul = chunk.data.indexOf(0);
      if (nul === -1) continue;
      const key = chunk.data.toString('latin1', 0, nul);
      if (key === 'chara' || key === 'ccv3') {
        const b64 = chunk.data.toString('utf8', nul + 1);
        const decoded = Buffer.from(b64, 'base64').toString('utf8');
        payloads[key] = JSON.parse(decoded);
      }
    }
  }
  return payloads;
}

export function stripCardPayloadsFromPng(buffer) {
  const chunks = readPngChunks(buffer);
  const cleaned = chunks.filter((chunk) => {
    if (chunk.type !== 'tEXt') return true;
    const nul = chunk.data.indexOf(0);
    if (nul === -1) return true;
    const key = chunk.data.toString('latin1', 0, nul);
    return key !== 'chara' && key !== 'ccv3';
  });
  return writePngChunks(cleaned);
}

export function embedCardIntoPng(coverPngBuffer, cardObj, { includeV3Chunk = true } = {}) {
  const chunks = readPngChunks(coverPngBuffer);
  const filtered = chunks.filter((chunk) => {
    if (chunk.type !== 'tEXt') return true;
    const nul = chunk.data.indexOf(0);
    if (nul === -1) return true;
    const key = chunk.data.toString('latin1', 0, nul);
    return key !== 'chara' && key !== 'ccv3';
  });
  const iend = filtered.pop();
  const encoded = Buffer.from(JSON.stringify(cardObj), 'utf8').toString('base64');
  filtered.push(makeTextChunk('chara', encoded));
  if (includeV3Chunk && (cardObj.spec === 'chara_card_v3' || cardObj.spec_version === '3.0')) {
    filtered.push(makeTextChunk('ccv3', encoded));
  }
  filtered.push(iend);
  return writePngChunks(filtered);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Inspects a PNG buffer for dimensions, color type, alpha channel presence,
 * and actual border/corner transparency (catches fake checkerboard white-bg PNGs!).
 */
export function inspectPngTransparency(buffer) {
  const chunks = readPngChunks(buffer);
  const ihdr = chunks.find((c) => c.type === 'IHDR');
  if (!ihdr || ihdr.data.length < 13) {
    throw new Error('PNG missing valid IHDR chunk');
  }
  const width = ihdr.data.readUInt32BE(0);
  const height = ihdr.data.readUInt32BE(4);
  const bitDepth = ihdr.data[8];
  const colorType = ihdr.data[9];
  const interlace = ihdr.data[12];
  const hasTrns = chunks.some((c) => c.type === 'tRNS');
  const hasAlphaChannel = colorType === 4 || colorType === 6 || hasTrns;

  const result = {
    width,
    height,
    bitDepth,
    colorType,
    interlace,
    hasAlphaChannel,
    transparentBorderRatio: 0,
    transparentCornerCount: 0,
    looksTransparent: false,
    note: '',
  };

  if (!hasAlphaChannel) {
    result.note = `colorType=${colorType} has no alpha channel`;
    return result;
  }

  // Full pixel scanline alpha inspection for standard non-interlaced 8-bit RGBA / Grayscale+Alpha
  if (interlace === 0 && bitDepth === 8 && (colorType === 6 || colorType === 4)) {
    const bpp = colorType === 6 ? 4 : 2;
    const stride = width * bpp;
    const idatBuf = Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data));
    const raw = zlib.inflateSync(idatBuf);
    const recon = Buffer.alloc(height * stride);

    for (let y = 0; y < height; y++) {
      const rowOffset = y * (stride + 1);
      const filterType = raw[rowOffset];
      const dstOffset = y * stride;
      for (let x = 0; x < stride; x++) {
        const rawByte = raw[rowOffset + 1 + x];
        const a = x >= bpp ? recon[dstOffset + x - bpp] : 0;
        const b = y > 0 ? recon[dstOffset - stride + x] : 0;
        const c = (x >= bpp && y > 0) ? recon[dstOffset - stride + x - bpp] : 0;
        let val = rawByte;
        if (filterType === 1) val = (rawByte + a) & 0xff;
        else if (filterType === 2) val = (rawByte + b) & 0xff;
        else if (filterType === 3) val = (rawByte + ((a + b) >> 1)) & 0xff;
        else if (filterType === 4) val = (rawByte + paethPredictor(a, b, c)) & 0xff;
        recon[dstOffset + x] = val;
      }
    }

    const alphaAt = (px, py) => recon[py * stride + px * bpp + (bpp - 1)];

    // Check 4 corners (inset 2px)
    const cx = Math.min(2, width - 1);
    const cy = Math.min(2, height - 1);
    const corners = [
      alphaAt(cx, cy),
      alphaAt(width - 1 - cx, cy),
      alphaAt(cx, height - 1 - cy),
      alphaAt(width - 1 - cx, height - 1 - cy),
    ];
    result.transparentCornerCount = corners.filter((a) => a < 32).length;

    // Sample top & side borders (skip bottom edge where waist-up character torso sits!)
    let borderSamples = 0;
    let borderTransparent = 0;
    const stepX = Math.max(1, Math.floor(width / 64));
    const stepY = Math.max(1, Math.floor(height / 64));
    for (let x = 0; x < width; x += stepX) {
      borderSamples++;
      if (alphaAt(x, 0) < 32) borderTransparent++;
    }
    for (let y = 0; y < Math.floor(height * 0.75); y += stepY) {
      borderSamples += 2;
      if (alphaAt(0, y) < 32) borderTransparent++;
      if (alphaAt(width - 1, y) < 32) borderTransparent++;
    }
    result.transparentBorderRatio = borderSamples > 0 ? Number((borderTransparent / borderSamples).toFixed(3)) : 0;
    result.looksTransparent = result.transparentBorderRatio >= 0.45 && result.transparentCornerCount >= 2;
    result.note = result.looksTransparent
      ? 'Verified true alpha transparency on upper/side borders'
      : `Alpha channel exists but borders appear opaque (borderRatio=${result.transparentBorderRatio}, corners=${result.transparentCornerCount}/4)`;
  } else {
    result.looksTransparent = hasAlphaChannel;
    result.note = `Alpha present (colorType=${colorType}, bitDepth=${bitDepth}, interlace=${interlace}); pixel scan skipped`;
  }

  return result;
}
