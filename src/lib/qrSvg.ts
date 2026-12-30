// Pure TypeScript ISO/IEC 18004 QR Code (Byte mode, EC Level L, Versions 1-6) SVG generator.
// Zero external dependencies; renders a single compact SVG path for table QR tent cards.

const EC_L_SPECS = [
  null,
  { size: 21, totalBytes: 26, ecPerBlock: 7, blocks: 1, align: [] as number[] }, // V1 (max 17 bytes)
  { size: 25, totalBytes: 44, ecPerBlock: 10, blocks: 1, align: [6, 18] }, // V2 (max 32 bytes)
  { size: 29, totalBytes: 70, ecPerBlock: 15, blocks: 1, align: [6, 22] }, // V3 (max 53 bytes)
  { size: 33, totalBytes: 100, ecPerBlock: 20, blocks: 1, align: [6, 26] }, // V4 (max 78 bytes)
  { size: 37, totalBytes: 134, ecPerBlock: 26, blocks: 1, align: [6, 30] }, // V5 (max 106 bytes)
  { size: 41, totalBytes: 172, ecPerBlock: 18, blocks: 2, align: [6, 34] }, // V6 (max 134 bytes)
] as const;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[(LOG[a]! + LOG[b]!) % 255]!;
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = EXP[i] ?? 0;
    for (let j = 0; j < poly.length; j++) {
      const pVal = poly[j] ?? 0;
      next[j] = (next[j] ?? 0) ^ pVal;
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(pVal, factor);
    }
    poly = next;
  }
  return poly.slice(1);
}

function rsRemainder(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array<number>(ecLen).fill(0);
  for (const b of data) {
    const factor = b ^ (res[0] ?? 0);
    res.shift();
    res.push(0);
    for (let j = 0; j < ecLen; j++) {
      res[j] = (res[j] ?? 0) ^ gfMul(gen[j] ?? 0, factor);
    }
  }
  return res;
}

function computeFormatBits(ecLevelBits: number, maskPattern: number): number {
  const data = (ecLevelBits << 3) | maskPattern;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;
  return bits;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let version = 0;
  for (let v = 1; v < EC_L_SPECS.length; v++) {
    const spec = EC_L_SPECS[v]!;
    const dataBytesCap = spec.totalBytes - spec.ecPerBlock * spec.blocks;
    if (bytes.length <= dataBytesCap - 2) {
      version = v;
      break;
    }
  }
  if (version === 0) {
    throw new RangeError("QR payload exceeds Version 6 Byte-mode capacity (134 bytes).");
  }

  const spec = EC_L_SPECS[version]!;
  const dataCodewordsCount = spec.totalBytes - spec.ecPerBlock * spec.blocks;

  // Build bit buffer: Mode (0100), Byte count (8 bits for V1-V6), payload, terminator, padding
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxDataBits = dataCodewordsCount * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j]!;
    dataBytes.push(byte);
  }
  const padBytes = [0xec, 0x11];
  for (let i = 0; dataBytes.length < dataCodewordsCount; i++) {
    dataBytes.push(padBytes[i % 2]!);
  }

  // Split into RS blocks (for V1-V5: 1 block; V6: 2 equal blocks of 68 bytes)
  const blockSize = Math.floor(dataCodewordsCount / spec.blocks);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataBytes.slice(offset, offset + blockSize);
    offset += blockSize;
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
  }

  const codewords: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (const blk of dataBlocks) codewords.push(blk[i]!);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) codewords.push(blk[i]!);
  }

  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFunc = (x: number, y: number, val: boolean) => {
    modules[y]![x] = val;
    isFunc[y]![x] = true;
  };

  // Finder patterns (3 corners) + separators
  const drawFinder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunc(x, y, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(i, 6, i % 2 === 0);
    setFunc(6, i, i % 2 === 0);
  }

  // Alignment patterns (for V2..V6 single bottom-right center at align[1], align[1])
  if (spec.align.length >= 2) {
    const c = spec.align[1]!;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunc(c + dx, c + dy, dist !== 1);
      }
    }
  }

  // Reserve format info cells (written after mask selection)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
    if (i < 8) setFunc(size - 1 - i, 8, false);
    if (i < 7) setFunc(8, size - 1 - i, false);
  }
  setFunc(8, size - 8, true); // Dark module

  // Zigzag placement of codewords
  const allBits: number[] = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) allBits.push((cw >>> b) & 1);
  }
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunc[y]![x] && bitIdx < allBits.length) {
          modules[y]![x] = allBits[bitIdx]! === 1;
          bitIdx++;
        }
      }
    }
  }

  // Evaluate mask 0..7 and pick lowest dark-balance / run penalty
  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let m = 0; m < 8; m++) {
    const candidate = modules.map((row, y) =>
      row.map((val, x) => {
        if (isFunc[y]![x]) return val;
        let flip = false;
        if (m === 0) flip = (x + y) % 2 === 0;
        else if (m === 1) flip = y % 2 === 0;
        else if (m === 2) flip = x % 3 === 0;
        else if (m === 3) flip = (x + y) % 3 === 0;
        else if (m === 4) flip = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
        else if (m === 5) flip = ((x * y) % 2) + ((x * y) % 3) === 0;
        else if (m === 6) flip = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
        else flip = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
        return flip ? !val : val;
      }),
    );

    // Format info bits (EC level L = 0b01)
    const fmt = computeFormatBits(0b01, m);
    for (let i = 0; i < 6; i++) candidate[8]![i] = ((fmt >>> i) & 1) === 1;
    candidate[8]![7] = ((fmt >>> 6) & 1) === 1;
    candidate[8]![8] = ((fmt >>> 7) & 1) === 1;
    candidate[7]![8] = ((fmt >>> 8) & 1) === 1;
    for (let i = 9; i < 15; i++) candidate[14 - i]![8] = ((fmt >>> i) & 1) === 1;
    for (let i = 0; i < 8; i++) candidate[8]![size - 1 - i] = ((fmt >>> (14 - i)) & 1) === 1;
    for (let i = 0; i < 7; i++) candidate[size - 1 - i]![8] = ((fmt >>> i) & 1) === 1;

    // Run-length + dark ratio penalty
    let score = 0;
    let dark = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (candidate[r]![c] === candidate[r]![c - 1]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
      for (let c = 0; c < size; c++) {
        if (candidate[r]![c]) dark++;
        if (r > 0 && c > 0 && candidate[r]![c] === candidate[r]![c - 1] && candidate[r]![c] === candidate[r - 1]![c] && candidate[r]![c] === candidate[r - 1]![c - 1]) {
          score += 3;
        }
      }
    }
    score += Math.abs(Math.round((dark * 100) / (size * size) - 50) / 5) * 10;
    if (score < bestScore) {
      bestScore = score;
      bestMask = m;
    }
  }

  // Apply winning mask + format info
  const out = modules.map((row, y) =>
    row.map((val, x) => {
      if (isFunc[y]![x]) return val;
      let flip = false;
      if (bestMask === 0) flip = (x + y) % 2 === 0;
      else if (bestMask === 1) flip = y % 2 === 0;
      else if (bestMask === 2) flip = x % 3 === 0;
      else if (bestMask === 3) flip = (x + y) % 3 === 0;
      else if (bestMask === 4) flip = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      else if (bestMask === 5) flip = ((x * y) % 2) + ((x * y) % 3) === 0;
      else if (bestMask === 6) flip = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      else flip = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      return flip ? !val : val;
    }),
  );
  const fmt = computeFormatBits(0b01, bestMask);
  for (let i = 0; i < 6; i++) out[8]![i] = ((fmt >>> i) & 1) === 1;
  out[8]![7] = ((fmt >>> 6) & 1) === 1;
  out[8]![8] = ((fmt >>> 7) & 1) === 1;
  out[7]![8] = ((fmt >>> 8) & 1) === 1;
  for (let i = 9; i < 15; i++) out[14 - i]![8] = ((fmt >>> i) & 1) === 1;
  for (let i = 0; i < 8; i++) out[8]![size - 1 - i] = ((fmt >>> (14 - i)) & 1) === 1;
  for (let i = 0; i < 7; i++) out[size - 1 - i]![8] = ((fmt >>> i) & 1) === 1;
  return out;
}

export function renderQrSvgPath(text: string): { viewBox: string; path: string; size: number } {
  const matrix = encodeQrMatrix(text);
  const size = matrix.length;
  const quiet = 4;
  const full = size + quiet * 2;
  const parts: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (matrix[y]![x]) {
        parts.push(`M${x + quiet},${y + quiet}h1v1h-1z`);
      }
    }
  }
  return {
    viewBox: `0 0 ${full} ${full}`,
    path: parts.join(""),
    size: full,
  };
}
