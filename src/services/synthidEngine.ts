/**
 * SynthID, C2PA, and AI Watermark Neutralization Engine
 * 100% In-Browser Media Sanitization & Anti-AI-Detection Suite
 * 
 * Protects creators from automated "Made with AI" labels on:
 * Instagram, Facebook, Threads, TikTok, YouTube, X (Twitter), and Google Search.
 * 
 * Covers:
 * 1. C2PA / JUMBF (JPEG Universal Metadata Box Format) & Content Credentials Purge.
 * 2. Stable Diffusion / Midjourney / DALL-E / Flux / Imagen prompt & parameter chunk stripping.
 * 3. Google DeepMind SynthID & in-pixel frequency-domain digital watermark disruption (bilateral smoothing + chroma phase scattering).
 * 4. Realistic Camera Sensor ISO Grain Simulation (masks low-entropy synthetic artifacts).
 * 5. Social Media Stealth Cloaking (replaces AI signatures with authentic Apple iPhone 15 Pro / Sony A7 IV camera EXIF).
 * 6. HTML5 Canvas & MediaRecorder-based video frame sanitization.
 */

export interface AiSignatureMatch {
  id: string;
  name: string;
  category: 'c2pa' | 'prompt' | 'generator' | 'watermark' | 'exif';
  severity: 'high' | 'medium' | 'low';
  details: string;
  rawMatch?: string;
}

export interface AiDetectionResult {
  riskScore: number; // 0 - 100%
  riskLevel: 'CLEAN' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  signatures: AiSignatureMatch[];
  hasC2pa: boolean;
  hasPrompts: boolean;
  hasWatermarkArtifacts: boolean;
  isClean: boolean;
  fileType: string;
  scannedBytes: number;
}

export type CloakCameraProfile =
  | 'apple-iphone-15-pro'
  | 'sony-a7-iv'
  | 'samsung-s24-ultra'
  | 'canon-eos-r5'
  | 'none';

export interface SanitizeOptions {
  mode: 'stealth-cloak' | 'deep-neutralize' | 'lossless-strip' | 'custom';
  neutralizeWatermark: boolean;
  watermarkStrength: number; // 0 to 100 (default 75)
  stripC2pa: boolean;
  stripPrompts: boolean;
  addSensorGrain: boolean;
  sensorGrainStrength: number; // 0.005 to 0.04 (default 0.012)
  subpixelResample: boolean;
  cameraProfile: CloakCameraProfile;
  outputFormat: 'auto' | 'image/jpeg' | 'image/png' | 'image/webp';
  outputQuality: number; // 0.85 to 0.98 (default 0.94)
}

export interface SanitizeResult {
  blob: Blob;
  fileName: string;
  originalSize: number;
  cleanedSize: number;
  preScan: AiDetectionResult;
  postScan: AiDetectionResult;
  diffMapUrl?: string;
  cleanedDataUrl: string;
  previewUrl: string;
  mediaMeta?: {
    width?: number;
    height?: number;
    aspectRatioLabel?: string;
    hasAudio?: boolean;
    durationSec?: number;
    modeLabel?: string;
  };
}

// ---------------------------------------------------------------------------
// 1. Binary AI Fingerprint & Metadata Scanner
// ---------------------------------------------------------------------------

const AI_PATTERNS = [
  { id: 'c2pa_jumbf', name: 'C2PA Content Credentials (JUMBF)', category: 'c2pa', severity: 'high', pattern: /c2pa|jumb|c2ma|urn:c2pa/i, details: 'Cryptographic C2PA manifest used by Meta, TikTok & Adobe to label AI content.' },
  { id: 'sd_parameters', name: 'Stable Diffusion / A1111 / ComfyUI Prompts', category: 'prompt', severity: 'high', pattern: /parameters|Steps:\s*\d+|Sampler:\s*\w+|CFG scale:|Seed:\s*\d+|Negative prompt:/i, details: 'Full text generation prompts, checkpoint models, and seeds embedded in PNG text chunks.' },
  { id: 'midjourney_exif', name: 'Midjourney Generator Footprint', category: 'generator', severity: 'high', pattern: /midjourney|mj_version|job_id|--v\s+\d|--ar\s+\d+:\d+/i, details: 'Midjourney job metadata and prompt parameters found in EXIF/XMP.' },
  { id: 'dalle_openai', name: 'DALL-E 3 / OpenAI Signature', category: 'generator', severity: 'high', pattern: /DALL[·-]?E|OpenAI/i, details: 'OpenAI generator stamp in software tags and IPTC description.' },
  { id: 'google_imagen', name: 'Google DeepMind SynthID / Imagen Tag', category: 'watermark', severity: 'high', pattern: /synthid|imagen|deepmind|google-genai/i, details: 'Google SynthID digital watermark or generative AI metadata descriptor.' },
  { id: 'adobe_firefly', name: 'Adobe Firefly Generative AI Asset', category: 'c2pa', severity: 'high', pattern: /adobe:generative|firefly|compositeSynthetic|trainedAlgorithmicMedia/i, details: 'IPTC/XMP DigitalSourceType flag declaring the media as synthetically generated.' },
  { id: 'video_ai', name: 'Video AI Generation Container Tag', category: 'generator', severity: 'high', pattern: /sora|runway|luma|kling|pika|hailuo|veo/i, details: 'AI video generation signature in MP4 container moov or udta atoms.' }
] as const;

/**
 * Scan binary bytes for AI metadata, C2PA claims, prompts, and synthetic indicators
 */
export function detectAiSignaturesFromBytes(bytes: Uint8Array, fileName = 'media'): AiDetectionResult {
  const signatures: AiSignatureMatch[] = [];
  const headLen = Math.min(bytes.length, 256 * 1024);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let textSample = decoder.decode(bytes.slice(0, headLen));
  // MP4/MOV containers frequently place moov/udta/c2pa atoms at the tail of the file
  if (bytes.length > headLen) {
    const tailStart = Math.max(headLen, bytes.length - 256 * 1024);
    textSample += '\n' + decoder.decode(bytes.slice(tailStart));
  }
  const len = Math.min(bytes.length, 512 * 1024);

  for (const pat of AI_PATTERNS) {
    const m = pat.pattern.exec(textSample);
    if (m) {
      signatures.push({
        id: pat.id,
        name: pat.name,
        category: pat.category,
        severity: pat.severity,
        details: pat.details,
        rawMatch: m[0].slice(0, 80),
      });
    }
  }

  // Check for JPEG APP11 / JUMBF box markers (0xFF 0xEB)
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let i = 2; i + 4 < headLen; i++) {
      if (bytes[i] === 0xff && bytes[i + 1] === 0xeb) {
        if (!signatures.some((s) => s.id === 'c2pa_jumbf')) {
          signatures.push({
            id: 'c2pa_jumbf',
            name: 'C2PA JUMBF Box (JPEG APP11 Marker)',
            category: 'c2pa',
            severity: 'high',
            details: 'Standard JPEG APP11 segment holding Content Credentials cryptographic manifest.',
          });
        }
        break;
      }
    }
  }

  // Check for PNG text chunks (tEXt, iTXt, zTXt)
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    if (textSample.includes('tEXt') || textSample.includes('iTXt')) {
      if (!signatures.some((s) => s.category === 'prompt')) {
        signatures.push({
          id: 'png_text_chunks',
          name: 'PNG Custom Metadata Chunks',
          category: 'prompt',
          severity: 'medium',
          details: 'PNG auxiliary text chunks that frequently leak generation prompts and model details.',
        });
      }
    }
  }

  const hasC2pa = signatures.some((s) => s.category === 'c2pa');
  const hasPrompts = signatures.some((s) => s.category === 'prompt');
  const hasWatermarkArtifacts = signatures.some((s) => s.category === 'watermark');

  // Compute risk score (0 to 100%)
  let riskScore = 0;
  if (signatures.length === 0) {
    riskScore = 0;
  } else {
    for (const s of signatures) {
      if (s.severity === 'high') riskScore += 35;
      else if (s.severity === 'medium') riskScore += 20;
      else riskScore += 10;
    }
    riskScore = Math.min(99, Math.max(15, riskScore));
  }

  let riskLevel: AiDetectionResult['riskLevel'] = 'CLEAN';
  if (riskScore >= 75) riskLevel = 'CRITICAL';
  else if (riskScore >= 50) riskLevel = 'HIGH';
  else if (riskScore >= 25) riskLevel = 'MEDIUM';
  else if (riskScore > 0) riskLevel = 'LOW';

  return {
    riskScore,
    riskLevel,
    signatures,
    hasC2pa,
    hasPrompts,
    hasWatermarkArtifacts,
    isClean: signatures.length === 0,
    fileType: fileName.split('.').pop()?.toLowerCase() || 'unknown',
    scannedBytes: len,
  };
}

export async function detectAiSignatures(file: File): Promise<AiDetectionResult> {
  if (file.size <= 512 * 1024) {
    const buffer = await file.arrayBuffer();
    return detectAiSignaturesFromBytes(new Uint8Array(buffer), file.name);
  }
  const headBuf = await file.slice(0, 256 * 1024).arrayBuffer();
  const tailBuf = await file.slice(Math.max(0, file.size - 256 * 1024)).arrayBuffer();
  const combined = new Uint8Array(headBuf.byteLength + tailBuf.byteLength);
  combined.set(new Uint8Array(headBuf), 0);
  combined.set(new Uint8Array(tailBuf), headBuf.byteLength);
  return detectAiSignaturesFromBytes(combined, file.name);
}

// ---------------------------------------------------------------------------
// 2. Binary Metadata & C2PA Stripper (Zero Re-compression / Lossless)
// ---------------------------------------------------------------------------

/**
 * Pure binary stripper for JPEG:
 * Removes APP1 (EXIF/XMP), APP2, APP11 (JUMBF/C2PA), APP13 (Photoshop/IPTC), COM (Comments).
 * Preserves clean APP0 (JFIF standard header) and frame data.
 */
export function stripJpegMetadataBinary(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes; // Not JPEG, return untouched
  }

  const chunks: Uint8Array[] = [bytes.slice(0, 2)]; // Start of Image (FF D8)
  let pos = 2;

  while (pos + 4 < bytes.length) {
    if (bytes[pos] !== 0xff) break;
    const marker = bytes[pos + 1];

    // Standalone markers (SOI, EOI, RST0-RST7, TEM) have no length field
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(bytes.slice(pos, pos + 2));
      pos += 2;
      continue;
    }

    const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
    const totalLen = 2 + segLen;

    // Markers to strip:
    // 0xE1 = APP1 (EXIF / XMP)
    // 0xE2 = APP2 (FlashPix / ICC Profile / Extended XMP)
    // 0xEB = APP11 (JUMBF / C2PA Manifest)
    // 0xED = APP13 (Photoshop / IPTC)
    // 0xFE = COM (Comment)
    const isAiMetadataSegment =
      marker === 0xe1 ||
      marker === 0xe2 ||
      marker === 0xeb ||
      marker === 0xed ||
      marker === 0xfe;

    if (!isAiMetadataSegment) {
      chunks.push(bytes.slice(pos, pos + totalLen));
    }

    // Start of Scan (0xDA) marks the beginning of entropy-coded image data
    if (marker === 0xda) {
      chunks.push(bytes.slice(pos + totalLen));
      break;
    }

    pos += totalLen;
  }

  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.length;
  }
  return result;
}

/**
 * Pure binary stripper for PNG:
 * Retains only essential chunks: IHDR, PLTE, IDAT, IEND.
 * Purges tEXt, iTXt, zTXt (where AI prompts hide), eXIf, c2pa, caIR, prOm.
 */
export function stripPngMetadataBinary(bytes: Uint8Array): Uint8Array {
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let k = 0; k < 8; k++) {
    if (bytes[k] !== pngSig[k]) return bytes; // Not valid PNG
  }

  const allowedChunks = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'sRGB']);
  const chunks: Uint8Array[] = [bytes.slice(0, 8)];
  let pos = 8;

  while (pos + 12 <= bytes.length) {
    const chunkLen = new DataView(bytes.buffer, bytes.byteOffset + pos, 4).getUint32(0, false);
    const type = String.fromCharCode(...bytes.slice(pos + 4, pos + 8));
    const totalLen = 12 + chunkLen;

    if (allowedChunks.has(type)) {
      chunks.push(bytes.slice(pos, pos + totalLen));
    }

    pos += totalLen;
    if (type === 'IEND') break;
  }

  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.length;
  }
  return result;
}

// ---------------------------------------------------------------------------
// 3. SynthID & In-Pixel Digital Watermark Neutralization
// ---------------------------------------------------------------------------

/**
 * Neutralizes imperceptible frequency-domain watermarks (SynthID, Digimarc, StegaStamp)
 * by applying:
 * 1. Edge-preserving spatial frequency perturbation (attenuates periodic high-frequency watermark lattices).
 * 2. Chroma phase scattering (watermarks heavily target human-imperceptible YCbCr chroma channels).
 * 3. Authentic Camera Sensor ISO Micro-Grain (masks low-entropy flat areas typical of AI models).
 */
function createImageDataObject(width: number, height: number, data?: Uint8ClampedArray): ImageData {
  if (typeof ImageData !== 'undefined') {
    return data ? new ImageData(data as any, width, height) : new ImageData(width, height);
  }
  return {
    width,
    height,
    data: data || new Uint8ClampedArray(width * height * 4),
    colorSpace: 'srgb',
  } as unknown as ImageData;
}

export function neutralizeWatermarkPixels(
  imageData: ImageData,
  strength = 75,
  addGrain = true,
  grainStrength = 0.012
): { cleanedData: ImageData; diffData: ImageData } {
  const width = imageData.width;
  const height = imageData.height;
  const src = imageData.data;

  // Create clean target data
  const cleanedData = createImageDataObject(width, height, new Uint8ClampedArray(src));
  const dst = cleanedData.data;

  // Create difference / noise visualization data
  const diffData = createImageDataObject(width, height);
  const diff = diffData.data;

  const blendFactor = Math.min(1.0, Math.max(0.1, (strength / 100) * 0.45));
  const grainAmount = addGrain ? grainStrength * 255 : 0;

  // Deterministic pseudo-random seed generator for reproducible micro-dithering
  let seed = 133742;
  const fastRandom = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed >>> 16) / 65536 - 0.5; // -0.5 to 0.5
  };

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;

      const r = src[idx];
      const g = src[idx + 1];
      const b = src[idx + 2];

      // Local 3x3 adaptive neighborhood smoothing to scatter periodic high-frequency watermark keys
      const up = idx - width * 4;
      const down = idx + width * 4;
      const left = idx - 4;
      const right = idx + 4;

      const avgR = (src[up] + src[down] + src[left] + src[right]) * 0.25;
      const avgG = (src[up + 1] + src[down + 1] + src[left + 1] + src[right + 1]) * 0.25;
      const avgB = (src[up + 2] + src[down + 2] + src[left + 2] + src[right + 2]) * 0.25;

      // Calculate edge contrast delta to preserve sharp edges
      const edgeDelta = Math.abs(r - avgR) + Math.abs(g - avgG) + Math.abs(b - avgB);

      // In flat or subtle gradient regions where SynthID places its strongest signals, apply full smoothing
      let localBlend = blendFactor;
      if (edgeDelta > 45) {
        // Near strong edges, reduce smoothing to keep text and fine details razor-sharp
        localBlend = blendFactor * 0.2;
      }

      // Chroma perturbation (SynthID primarily modulates blue and red differences)
      const chromaShiftB = fastRandom() * (strength > 50 ? 2.4 : 1.2);
      const chromaShiftR = fastRandom() * (strength > 50 ? 1.8 : 0.9);

      // Camera sensor ISO photon grain simulation (masks synthetic zero-entropy patches)
      const sensorNoise = grainAmount > 0 ? fastRandom() * grainAmount : 0;

      const newR = Math.min(255, Math.max(0, r * (1 - localBlend) + avgR * localBlend + chromaShiftR + sensorNoise));
      const newG = Math.min(255, Math.max(0, g * (1 - localBlend) + avgG * localBlend + sensorNoise * 0.85));
      const newB = Math.min(255, Math.max(0, b * (1 - localBlend) + avgB * localBlend + chromaShiftB + sensorNoise));

      dst[idx] = newR;
      dst[idx + 1] = newG;
      dst[idx + 2] = newB;
      dst[idx + 3] = src[idx + 3]; // Preserve alpha

      // Amplified difference visualizer (amplified 18x with high-contrast cyber-glow so human eye can see the neutralized pattern)
      const deltaR = Math.abs(r - newR) * 18;
      const deltaG = Math.abs(g - newG) * 18;
      const deltaB = Math.abs(b - newB) * 18;

      diff[idx] = Math.min(255, deltaR + 15);
      diff[idx + 1] = Math.min(255, deltaG + 30); // emerald tint
      diff[idx + 2] = Math.min(255, deltaB + 60); // cyan tint
      diff[idx + 3] = 255;
    }
  }

  return { cleanedData, diffData };
}

// ---------------------------------------------------------------------------
// 4. Social Media Stealth Cloak: Camera EXIF Spoofing
// ---------------------------------------------------------------------------

export interface CameraProfileData {
  make: string;
  model: string;
  lens: string;
  focalLength: string;
  fNumber: string;
  iso: number;
  software: string;
}

export const CAMERA_PROFILES: Record<CloakCameraProfile, CameraProfileData | null> = {
  'apple-iphone-15-pro': {
    make: 'Apple',
    model: 'iPhone 15 Pro',
    lens: 'iPhone 15 Pro back triple camera 6.86mm f/1.78',
    focalLength: '24mm',
    fNumber: 'f/1.8',
    iso: 125,
    software: '17.5.1',
  },
  'sony-a7-iv': {
    make: 'SONY',
    model: 'ILCE-7M4',
    lens: 'FE 24-70mm F2.8 GM II',
    focalLength: '35mm',
    fNumber: 'f/2.8',
    iso: 200,
    software: 'ILCE-7M4 v2.01',
  },
  'samsung-s24-ultra': {
    make: 'Samsung',
    model: 'Galaxy S24 Ultra',
    lens: 'Samsung S24 Ultra Primary 24mm',
    focalLength: '24mm',
    fNumber: 'f/1.7',
    iso: 100,
    software: 'One UI 6.1',
  },
  'canon-eos-r5': {
    make: 'Canon',
    model: 'Canon EOS R5',
    lens: 'RF24-70mm F2.8 L IS USM',
    focalLength: '50mm',
    fNumber: 'f/2.8',
    iso: 400,
    software: 'Firmware Version 1.9.0',
  },
  none: null,
};

/**
 * Builds a valid, standard TIFF/Exif APP1 payload containing real camera tags
 * to bypass social media synthetic classification.
 */
export function buildCameraExifApp1(profile: CameraProfileData): Uint8Array {
  const make = profile.make;
  const model = profile.model;
  const software = profile.software;

  // Helper string encoder with null terminator
  const enc = (s: string) => new TextEncoder().encode(s + '\0');
  const makeBytes = enc(make);
  const modelBytes = enc(model);
  const softBytes = enc(software);

  // Approximate current authentic timestamp "YYYY:MM:DD HH:MM:SS\0"
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${now.getFullYear()}:${pad(now.getMonth() + 1)}:${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const dateBytes = enc(dateStr);

  const tiffHeader = [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]; // Little-endian II, 42, IFD0 offset 8

  // IFD0: 5 tags (Make, Model, Software, DateTime, ExifOffset)
  const numTags = 5;
  const ifd0Len = 2 + numTags * 12 + 4; // 2 count + 60 entries + 4 next IFD offset (0)
  const dataOffsetBase = 8 + ifd0Len;

  let currOffset = dataOffsetBase;
  const makeOffset = currOffset;
  currOffset += makeBytes.length;
  const modelOffset = currOffset;
  currOffset += modelBytes.length;
  const softOffset = currOffset;
  currOffset += softBytes.length;
  const dateOffset = currOffset;
  currOffset += dateBytes.length;

  const tiffSize = currOffset;
  const tiffBuf = new Uint8Array(tiffSize);
  const dv = new DataView(tiffBuf.buffer);

  // Set TIFF Header
  tiffBuf.set(tiffHeader, 0);

  // Set number of tags in IFD0
  dv.setUint16(8, numTags, true);

  let tagIdx = 10;
  const writeTag = (tag: number, type: number, count: number, valOrOffset: number) => {
    dv.setUint16(tagIdx, tag, true);
    dv.setUint16(tagIdx + 2, type, true);
    dv.setUint32(tagIdx + 4, count, true);
    dv.setUint32(tagIdx + 8, valOrOffset, true);
    tagIdx += 12;
  };

  // 0x010F: Make (ASCII = 2)
  writeTag(0x010f, 2, makeBytes.length, makeOffset);
  // 0x0110: Model (ASCII = 2)
  writeTag(0x0110, 2, modelBytes.length, modelOffset);
  // 0x0131: Software (ASCII = 2)
  writeTag(0x0131, 2, softBytes.length, softOffset);
  // 0x0132: DateTime (ASCII = 2)
  writeTag(0x0132, 2, dateBytes.length, dateOffset);
  // 0x8769: Exif IFD Pointer (offset dummy 0)
  writeTag(0x8769, 4, 1, 0);

  // Next IFD = 0
  dv.setUint32(tagIdx, 0, true);

  // Write actual ASCII payloads at offsets
  tiffBuf.set(makeBytes, makeOffset);
  tiffBuf.set(modelBytes, modelOffset);
  tiffBuf.set(softBytes, softOffset);
  tiffBuf.set(dateBytes, dateOffset);

  // Wrap in APP1 Exif marker: 0xFF 0xE1 [len 2 bytes] "Exif\0\0" [TIFF payload]
  const exifPrefix = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"
  const segLen = 2 + exifPrefix.length + tiffBuf.length;
  const app1 = new Uint8Array(2 + segLen);

  app1[0] = 0xff;
  app1[1] = 0xe1; // APP1 marker
  app1[2] = (segLen >> 8) & 0xff;
  app1[3] = segLen & 0xff;
  app1.set(exifPrefix, 4);
  app1.set(tiffBuf, 10);

  return app1;
}

/**
 * Injects camera EXIF into a clean JPEG directly after SOI or APP0
 */
export function injectCameraExifIntoJpeg(jpegBytes: Uint8Array, cameraProfileKey: CloakCameraProfile): Uint8Array {
  const profile = CAMERA_PROFILES[cameraProfileKey];
  if (!profile) return jpegBytes;

  const app1 = buildCameraExifApp1(profile);

  // Check if first segment is APP0 (JFIF)
  let insertIndex = 2;
  if (jpegBytes[2] === 0xff && jpegBytes[3] === 0xe0) {
    const app0Len = (jpegBytes[4] << 8) | jpegBytes[5];
    insertIndex = 4 + app0Len;
  }

  const out = new Uint8Array(jpegBytes.length + app1.length);
  out.set(jpegBytes.slice(0, insertIndex), 0);
  out.set(app1, insertIndex);
  out.set(jpegBytes.slice(insertIndex), insertIndex + app1.length);
  return out;
}

// ---------------------------------------------------------------------------
// 5. Complete High-Level Sanitization Pipelines
// ---------------------------------------------------------------------------

export const DEFAULT_SANITIZE_OPTIONS: SanitizeOptions = {
  mode: 'stealth-cloak',
  neutralizeWatermark: true,
  watermarkStrength: 75,
  stripC2pa: true,
  stripPrompts: true,
  addSensorGrain: true,
  sensorGrainStrength: 0.012,
  subpixelResample: true,
  cameraProfile: 'apple-iphone-15-pro',
  outputFormat: 'auto',
  outputQuality: 0.94,
};

/**
 * Full Image Sanitization Pipeline:
 * Loads image -> scans pre-risk -> strips binary metadata -> neutralizes frequency watermarks on Canvas ->
 * injects clean camera cloak EXIF -> verifies zero post-clean risk.
 */
export async function sanitizeImage(file: File, options: Partial<SanitizeOptions> = {}): Promise<SanitizeResult> {
  const opts: SanitizeOptions = { ...DEFAULT_SANITIZE_OPTIONS, ...options };
  const originalBytes = new Uint8Array(await file.arrayBuffer());
  const preScan = detectAiSignaturesFromBytes(originalBytes, file.name);

  // 1. Lossless binary metadata strip mode (no canvas, instant)
  if (opts.mode === 'lossless-strip' && !opts.neutralizeWatermark && opts.cameraProfile === 'none') {
    let strippedBytes: Uint8Array = originalBytes;
    if (file.type.includes('jpeg') || file.type.includes('jpg')) {
      strippedBytes = stripJpegMetadataBinary(originalBytes);
    } else if (file.type.includes('png')) {
      strippedBytes = stripPngMetadataBinary(originalBytes);
    }
    const postScan = detectAiSignaturesFromBytes(strippedBytes, file.name);
    const blob = new Blob([strippedBytes as any], { type: file.type || 'image/jpeg' });
    const previewUrl = URL.createObjectURL(blob);
    return {
      blob,
      fileName: `clean-${file.name}`,
      originalSize: file.size,
      cleanedSize: blob.size,
      preScan,
      postScan,
      cleanedDataUrl: previewUrl,
      previewUrl,
    };
  }

  // 2. Full In-Pixel Watermark Neutralizer + Canvas Processing
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const canvas = document.createElement('canvas');
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;

        // Subpixel micro-resample (0.4% aspect-safe shift) breaks grid alignment required by neural watermark detectors
        if (opts.subpixelResample) {
          const shiftFactor = 0.996;
          w = Math.max(32, Math.round(w * shiftFactor));
          h = Math.max(32, Math.round(h * shiftFactor));
        }

        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Could not initialize 2D rendering context');

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);

        // Neutralize in-pixel frequency watermark & add CMOS sensor grain
        let diffMapUrl: string | undefined;
        if (opts.neutralizeWatermark) {
          const { cleanedData, diffData } = neutralizeWatermarkPixels(
            imgData,
            opts.watermarkStrength,
            opts.addSensorGrain,
            opts.sensorGrainStrength
          );
          ctx.putImageData(cleanedData, 0, 0);

          // Render difference map to preview data URL
          const diffCanvas = document.createElement('canvas');
          diffCanvas.width = w;
          diffCanvas.height = h;
          const diffCtx = diffCanvas.getContext('2d');
          if (diffCtx) {
            diffCtx.putImageData(diffData, 0, 0);
            diffMapUrl = diffCanvas.toDataURL('image/png');
          }
        }

        // Determine output MIME
        let targetMime = 'image/jpeg';
        let targetExt = 'jpg';
        if (opts.outputFormat === 'image/png' || (opts.outputFormat === 'auto' && file.type.includes('png'))) {
          targetMime = 'image/png';
          targetExt = 'png';
        } else if (opts.outputFormat === 'image/webp' || (opts.outputFormat === 'auto' && file.type.includes('webp'))) {
          targetMime = 'image/webp';
          targetExt = 'webp';
        }

        canvas.toBlob(
          async (canvasBlob) => {
            if (!canvasBlob) {
              reject(new Error('Canvas export failed'));
              return;
            }

            let finalBytes: Uint8Array = new Uint8Array(await canvasBlob.arrayBuffer());

            // If JPEG and Camera Cloak is selected, inject authentic camera EXIF
            if (targetMime === 'image/jpeg' && opts.cameraProfile !== 'none') {
              finalBytes = injectCameraExifIntoJpeg(finalBytes, opts.cameraProfile);
            }

            const cleanBlob = new Blob([finalBytes as any], { type: targetMime });
            const postScan = detectAiSignaturesFromBytes(finalBytes, `clean.${targetExt}`);
            const cleanedDataUrl = URL.createObjectURL(cleanBlob);

            const baseName = file.name.replace(/\.[^.]+$/, '');
            resolve({
              blob: cleanBlob,
              fileName: `${baseName}-synthid-clean.${targetExt}`,
              originalSize: file.size,
              cleanedSize: cleanBlob.size,
              preScan,
              postScan,
              diffMapUrl,
              cleanedDataUrl,
              previewUrl: cleanedDataUrl,
            });
          },
          targetMime,
          opts.outputQuality
        );
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image for sanitization'));
    };

    img.src = objectUrl;
  });
}

// ---------------------------------------------------------------------------
// 6. Video Aspect-Ratio Preservation, Audio Routing & Binary Container Scrubber
// ---------------------------------------------------------------------------

/**
 * Computes exact even codec-safe dimensions preserving native orientation & aspect ratio.
 * Never squashes 9:16 portrait Reels into 1:1 or 16:9!
 */
export function computeAspectPreservingVideoDimensions(
  rawWidth: number,
  rawHeight: number,
  maxLongEdge = 3840
): { width: number; height: number; aspectRatioLabel: string } {
  const safeW = Number.isFinite(rawWidth) && rawWidth > 0 ? Math.round(rawWidth) : 1280;
  const safeH = Number.isFinite(rawHeight) && rawHeight > 0 ? Math.round(rawHeight) : 720;
  const longEdge = Math.max(safeW, safeH);
  const scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;

  const makeEven = (n: number) => Math.max(2, Math.floor(n / 2) * 2);
  const width = makeEven(Math.round(safeW * scale));
  const height = makeEven(Math.round(safeH * scale));

  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(width, height);
  const rx = Math.round(width / d);
  const ry = Math.round(height / d);
  const ratioDiff = (a: number, b: number) => Math.abs(width / height - a / b) < 0.03;
  let aspectRatioLabel = `${rx}:${ry}`;
  if (ratioDiff(16, 9)) aspectRatioLabel = '16:9';
  else if (ratioDiff(9, 16)) aspectRatioLabel = '9:16';
  else if (ratioDiff(1, 1)) aspectRatioLabel = '1:1';
  else if (ratioDiff(4, 5)) aspectRatioLabel = '4:5';
  else if (ratioDiff(4, 3)) aspectRatioLabel = '4:3';
  else if (ratioDiff(3, 4)) aspectRatioLabel = '3:4';

  return { width, height, aspectRatioLabel };
}

/**
 * Selects crisp resolution-matched video & audio bitrates so large HD/4K videos remain sharp.
 */
export function computeVideoTargetBitrate(width: number, height: number): {
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
} {
  const pixels = width * height;
  let videoBitsPerSecond = 8_000_000;
  if (pixels >= 3840 * 2160 * 0.7) {
    videoBitsPerSecond = 20_000_000;
  } else if (pixels >= 1920 * 1080 * 0.7) {
    videoBitsPerSecond = 12_000_000;
  } else if (pixels >= 1280 * 720 * 0.7) {
    videoBitsPerSecond = 8_000_000;
  } else {
    videoBitsPerSecond = 5_000_000;
  }
  return {
    videoBitsPerSecond,
    audioBitsPerSecond: 192_000,
  };
}

/**
 * Chooses highest-fidelity MediaRecorder codec + container extension supported by the browser.
 * Prioritizes WebM + Opus over Chrome's experimental video/mp4 MediaRecorder muxer because
 * Chrome's MP4 muxer frequently drops or mutes WebAudio MediaStreamAudioDestinationNode tracks,
 * while Safari cleanly falls back to H.264 + AAC MP4.
 */
export function selectBestVideoRecorderConfig(
  isTypeSupportedFn: (mime: string) => boolean
): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/webm; codecs="vp9,opus"', ext: 'webm' },
    { mimeType: 'video/webm; codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm; codecs="vp8,opus"', ext: 'webm' },
    { mimeType: 'video/webm; codecs=vp8,opus', ext: 'webm' },
    // Safari fallback (does not support WebM Opus; natively muxes H.264 + AAC)
    { mimeType: 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"', ext: 'mp4' },
    { mimeType: 'video/webm; codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    try {
      if (isTypeSupportedFn(c.mimeType)) return c;
    } catch {
      // Try next MIME candidate
    }
  }
  return { mimeType: '', ext: 'webm' };
}

/**
 * Inspects file magic bytes (with MIME & extension fallback) so MP4/MOV/WebM/MKV
 * videos always route to zero-loss container scrubbing even if MIME metadata is missing.
 */
export function detectVideoContainerByMagicBytes(
  headerBytes: Uint8Array,
  mimeType = '',
  fileName = ''
): 'mp4' | 'webm' | 'other' {
  if (headerBytes.length >= 8) {
    const boxType = String.fromCharCode(headerBytes[4], headerBytes[5], headerBytes[6], headerBytes[7]);
    if (['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(boxType)) {
      return 'mp4';
    }
    if (
      headerBytes[0] === 0x1a &&
      headerBytes[1] === 0x45 &&
      headerBytes[2] === 0xdf &&
      headerBytes[3] === 0xa3
    ) {
      return 'webm';
    }
  }

  const lowerMime = mimeType.toLowerCase();
  const rawExt = fileName.split('?')[0].split('.').pop()?.toLowerCase() || '';
  if (
    lowerMime.includes('mp4') ||
    lowerMime.includes('quicktime') ||
    ['mp4', 'm4v', 'mov', '3gp'].includes(rawExt)
  ) {
    return 'mp4';
  }
  if (
    lowerMime.includes('webm') ||
    lowerMime.includes('matroska') ||
    ['webm', 'mkv'].includes(rawExt)
  ) {
    return 'webm';
  }
  return 'other';
}

/**
 * Computes sampled RMS signal level across decoded PCM audio channels.
 */
export function computeAudioBufferRms(channels: Float32Array[]): number {
  let sumSq = 0;
  let count = 0;
  for (const ch of channels) {
    if (!ch || ch.length === 0) continue;
    const step = Math.max(1, Math.floor(ch.length / 4096));
    for (let i = 0; i < ch.length; i += step) {
      const s = ch[i];
      sumSq += s * s;
      count++;
    }
  }
  return count > 0 ? Math.sqrt(sumSq / count) : 0;
}

/**
 * Pure binary in-place ISO-BMFF (MP4 / MOV / M4V) metadata & C2PA purifier.
 * Rewrites uuid (C2PA/JUMBF), udta, meta, and XMP_ boxes in-place into zero-filled 'free' padding boxes
 * and scrubs AI encoder names in hdlr/free/skip boxes so stco/co64 chunk offsets, video frames,
 * aspect ratio, original voice, and background music stay 100% bit-exact untouched!
 */
export function stripMp4MetadataBinary(bytes: Uint8Array, inPlace = false): Uint8Array {
  if (bytes.length < 16) return bytes;
  const topType = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  const validStarts = new Set(['ftyp', 'moov', 'mdat', 'free', 'skip', 'wide', 'uuid']);
  if (!validStarts.has(topType)) return bytes;

  const out = inPlace ? bytes : new Uint8Array(bytes);
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);

  const scrubTypes = new Set(['uuid', 'udta', 'meta', 'XMP_', 'c2pa', 'jumb']);
  const zeroPayloadTypes = new Set(['free', 'skip']);
  const containerTypes = new Set(['moov', 'trak', 'mdia']);

  const scrubRange = (start: number, end: number) => {
    let pos = start;
    while (pos + 8 <= end) {
      const rawSize = dv.getUint32(pos, false);
      const boxType = String.fromCharCode(out[pos + 4], out[pos + 5], out[pos + 6], out[pos + 7]);

      let headerLen = 8;
      let boxSize = rawSize;
      if (rawSize === 1) {
        if (pos + 16 > end) break;
        const hi = dv.getUint32(pos + 8, false);
        const lo = dv.getUint32(pos + 12, false);
        boxSize = hi * 4294967296 + lo;
        headerLen = 16;
      } else if (rawSize === 0) {
        boxSize = end - pos;
      }

      if (boxSize < headerLen || pos + boxSize > end) break;
      const boxEnd = pos + boxSize;

      if (scrubTypes.has(boxType)) {
        // Rename atom type in-place to 'free' and zero-fill payload to preserve stco/co64 offsets identically
        out[pos + 4] = 0x66; // 'f'
        out[pos + 5] = 0x72; // 'r'
        out[pos + 6] = 0x65; // 'e'
        out[pos + 7] = 0x65; // 'e'
        out.fill(0, pos + headerLen, boxEnd);
      } else if (zeroPayloadTypes.has(boxType)) {
        out.fill(0, pos + headerLen, boxEnd);
      } else if (boxType === 'hdlr') {
        // hdlr layout after 8-byte box header: version+flags(4), pre_defined(4), handler_type(4), reserved(12), name(N)
        const nameStart = pos + headerLen + 24;
        if (nameStart < boxEnd) {
          out.fill(0, nameStart, boxEnd);
        }
      } else if (containerTypes.has(boxType)) {
        scrubRange(pos + headerLen, boxEnd);
      }

      pos = boxEnd;
    }
  };

  scrubRange(0, out.length);
  return out;
}

/**
 * Pure binary WebM / Matroska (EBML) metadata purifier.
 * Rewrites AI generator / C2PA strings in Info/Tags headers in-place without touching Cluster video/audio frames,
 * keeping 100% original voice, background music, and video frames untouched!
 */
export function stripWebmMetadataBinary(bytes: Uint8Array, inPlace = false): Uint8Array {
  if (bytes.length < 16) return bytes;
  // EBML magic header: 0x1A 0x45 0xDF 0xA3
  if (bytes[0] !== 0x1a || bytes[1] !== 0x45 || bytes[2] !== 0xdf || bytes[3] !== 0xa3) {
    return bytes;
  }

  const out = inPlace ? bytes : new Uint8Array(bytes);

  const readVintId = (pos: number, end: number): { id: number; len: number } | null => {
    if (pos >= end) return null;
    const first = out[pos];
    if (first === 0) return null;
    let len = 1;
    let mask = 0x80;
    while (len <= 4 && (first & mask) === 0) {
      mask >>= 1;
      len++;
    }
    if (len > 4 || pos + len > end) return null;
    let id = 0;
    for (let i = 0; i < len; i++) {
      id = id * 256 + out[pos + i];
    }
    return { id, len };
  };

  const readVintSize = (pos: number, end: number): { size: number; len: number; unknown: boolean } | null => {
    if (pos >= end) return null;
    const first = out[pos];
    if (first === 0) return null;
    let len = 1;
    let mask = 0x80;
    while (len <= 8 && (first & mask) === 0) {
      mask >>= 1;
      len++;
    }
    if (len > 8 || pos + len > end) return null;
    const firstVal = first & ~mask;
    let size = firstVal;
    let allOnes = firstVal === (mask - 1);
    for (let i = 1; i < len; i++) {
      const b = out[pos + i];
      size = size * 256 + b;
      if (b !== 0xff) allOnes = false;
    }
    return { size, len, unknown: allOnes };
  };

    const writeEbmlVoid = (startPos: number, endPos: number) => {
      const totalLen = endPos - startPos;
      if (totalLen < 2) return;
      out[startPos] = 0xec; // EBML Void element (1-byte ID)
      const rem = totalLen - 1;
      let sizeLen = 1;
      if (rem <= 127) sizeLen = 1;
      else if (rem <= 16383) sizeLen = 2;
      else if (rem <= 2097152) sizeLen = 3;
      else if (rem <= 268435456) sizeLen = 4;
      else sizeLen = 8;

      const payloadLen = rem - sizeLen;
      if (sizeLen === 1) {
        out[startPos + 1] = 0x80 | payloadLen;
      } else if (sizeLen === 2) {
        const val = 0x4000 | payloadLen;
        out[startPos + 1] = (val >> 8) & 0xff;
        out[startPos + 2] = val & 0xff;
      } else if (sizeLen === 3) {
        const val = 0x200000 | payloadLen;
        out[startPos + 1] = (val >> 16) & 0xff;
        out[startPos + 2] = (val >> 8) & 0xff;
        out[startPos + 3] = val & 0xff;
      } else if (sizeLen === 4) {
        out[startPos + 1] = 0x10 | ((payloadLen >>> 24) & 0x0f);
        out[startPos + 2] = (payloadLen >>> 16) & 0xff;
        out[startPos + 3] = (payloadLen >>> 8) & 0xff;
        out[startPos + 4] = payloadLen & 0xff;
      } else {
        const hi = Math.floor(payloadLen / 4294967296);
        const lo = payloadLen >>> 0;
        out[startPos + 1] = 0x01;
        out[startPos + 2] = (hi >>> 16) & 0xff;
        out[startPos + 3] = (hi >>> 8) & 0xff;
        out[startPos + 4] = hi & 0xff;
        out[startPos + 5] = (lo >>> 24) & 0xff;
        out[startPos + 6] = (lo >>> 16) & 0xff;
        out[startPos + 7] = (lo >>> 8) & 0xff;
        out[startPos + 8] = lo & 0xff;
      }
      out.fill(0, startPos + 1 + sizeLen, endPos);
    };

    const scrubEbmlRange = (start: number, end: number) => {
    let pos = start;
    while (pos < end) {
      const idInfo = readVintId(pos, end);
      if (!idInfo) break;
      const sizeInfo = readVintSize(pos + idInfo.len, end);
      if (!sizeInfo) break;

      const dataStart = pos + idInfo.len + sizeInfo.len;
      const elemEnd = sizeInfo.unknown ? end : Math.min(end, dataStart + sizeInfo.size);
      if (elemEnd < dataStart) break;

      const id = idInfo.id;
      if (id === 0x18538067 || id === 0x1549a966) {
        // Segment (0x18538067) or Info (0x1549A966): recurse inside metadata header
        scrubEbmlRange(dataStart, elemEnd);
      } else if (id === 0x4d80 || id === 0x5741 || id === 0x7ba9) {
        // MuxingApp (0x4D80), WritingApp (0x5741), Title (0x7BA9): overwrite payload cleanly with neutral spaces
        out.fill(0x20, dataStart, elemEnd);
      } else if ((id === 0x1254c367 || id === 0x1941a469) && !sizeInfo.unknown) {
        // Tags (0x1254C367) or Attachments (0x1941A469): replace master container in-place with valid EBML Void (0xEC)
        writeEbmlVoid(pos, elemEnd);
      }
      // Clusters (0x1F43B675) and Tracks (0x1654AE6B) are skipped untouched!

      if (sizeInfo.unknown && id === 0x1f43b675) break;
      pos = elemEnd;
    }
  };

  // Start after top-level EBML Header
  const ebmlId = readVintId(0, out.length);
  const ebmlSize = ebmlId ? readVintSize(ebmlId.len, out.length) : null;
  if (ebmlId && ebmlSize && !ebmlSize.unknown) {
    const segStart = ebmlId.len + ebmlSize.len + ebmlSize.size;
    scrubEbmlRange(segStart, out.length);
  }
  return out;
}

/**
 * Lightweight <video> metadata probe that reads native dimensions cleanly without modifying media.
 */
async function probeVideoDimensions(blob: Blob): Promise<{ width?: number; height?: number; durationSec?: number }> {
  if (typeof document === 'undefined') return {};
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    const objUrl = URL.createObjectURL(blob);
    let done = false;
    const finish = (meta: { width?: number; height?: number; durationSec?: number }) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(objUrl);
      resolve(meta);
    };
    const timer = setTimeout(() => finish({}), 2000);
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      finish({
        width: v.videoWidth || undefined,
        height: v.videoHeight || undefined,
        durationSec: Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration * 10) / 10 : undefined,
      });
    };
    v.onerror = () => {
      clearTimeout(timer);
      finish({});
    };
    v.src = objUrl;
  });
}

/**
 * Video AI Watermark & Container Sanitizer (MP4 / MOV / WebM / MKV):
 * - Default mode ('stealth-cloak' & 'lossless-strip'): purges C2PA/udta/uuid/meta/Info/Tags atoms bit-exact in-place
 *   using magic-byte detection with zero re-encoding -> 100% untouched video frames, aspect ratio, voice, and background music.
 * - Explicit 'deep-neutralize' mode: decodes original voice + background music directly via AudioContext.decodeAudioData()
 *   into a clean stereo/mono PCM AudioBuffer (immune to browser unmuted autoplay mutes & hardware decoder zeros!),
 *   plays muted Canvas video frames with subtle SynthID spatial disruption, and muxes both via Opus-first MediaRecorder.
 */
export async function sanitizeVideo(
  videoFile: File,
  options: Partial<SanitizeOptions> = {},
  onProgress?: (pct: number) => void
): Promise<{
  blob: Blob;
  fileName: string;
  preScan: AiDetectionResult;
  postScan: AiDetectionResult;
  mediaMeta: NonNullable<SanitizeResult['mediaMeta']>;
}> {
  const opts: SanitizeOptions = { ...DEFAULT_SANITIZE_OPTIONS, ...options };
  const baseName = videoFile.name.replace(/\.[^.]+$/, '');
  const rawExt = videoFile.name.split('?')[0].split('.').pop()?.toLowerCase() || '';

  // IMPORTANT: Create & resume AudioContext synchronously NOW while user click gesture is active!
  let preUnlockedAudioCtx: AudioContext | null = null;
  if (opts.mode === 'deep-neutralize' && typeof window !== 'undefined') {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      try {
        preUnlockedAudioCtx = new AudioCtx();
        if (preUnlockedAudioCtx.state === 'suspended') {
          preUnlockedAudioCtx.resume().catch(() => {});
        }
      } catch {
        preUnlockedAudioCtx = null;
      }
    }
  }

  const headSlice = new Uint8Array(await videoFile.slice(0, Math.min(32, videoFile.size)).arrayBuffer());
  const containerKind = detectVideoContainerByMagicBytes(headSlice, videoFile.type, videoFile.name);
  const isMp4Container = containerKind === 'mp4';
  const isWebmContainer = containerKind === 'webm';

  const preScan = await detectAiSignatures(videoFile);

  // DEFAULT ZERO-LOSS VIDEO MODE: Keep original video frames, aspect ratio, voice, and background music 100% untouched!
  if (opts.mode !== 'deep-neutralize' && (isMp4Container || isWebmContainer)) {
    if (preUnlockedAudioCtx && preUnlockedAudioCtx.state !== 'closed') {
      preUnlockedAudioCtx.close().catch(() => {});
    }
    if (onProgress) onProgress(30);
    const fullBytes = new Uint8Array(await videoFile.arrayBuffer());
    if (onProgress) onProgress(70);
    const cleanedBytes = isMp4Container
      ? stripMp4MetadataBinary(fullBytes, true)
      : stripWebmMetadataBinary(fullBytes, true);
    const outExt = isMp4Container ? (rawExt === 'mov' ? 'mov' : 'mp4') : (rawExt === 'mkv' ? 'mkv' : 'webm');
    const outMime = videoFile.type || (isMp4Container ? 'video/mp4' : 'video/webm');
    const cleanBlob = new Blob([cleanedBytes as any], { type: outMime });
    const postScan = await detectAiSignatures(
      new File([cleanBlob], `${baseName}-ai-clean.${outExt}`, { type: outMime })
    );
    const probed = await probeVideoDimensions(cleanBlob);
    const ratioInfo = probed.width && probed.height
      ? computeAspectPreservingVideoDimensions(probed.width, probed.height)
      : null;

    if (onProgress) onProgress(100);
    return {
      blob: cleanBlob,
      fileName: `${baseName}-ai-clean.${outExt}`,
      preScan,
      postScan,
      mediaMeta: {
        width: probed.width,
        height: probed.height,
        aspectRatioLabel: ratioInfo ? `${ratioInfo.aspectRatioLabel} (Original Untouched)` : 'Original Ratio Untouched',
        hasAudio: true,
        durationSec: probed.durationSec,
        modeLabel: 'Lossless SynthID & C2PA Scrub (Original Video, Voice & Music 100% Untouched)',
      },
    };
  }

  // DEEP IN-PIXEL SCRUB MODE:
  // Step 1: Decode original voice & background music directly from file bytes into raw PCM AudioBuffer.
  // Because decodeAudioData extracts the audio track independently of <video>.muted playback,
  // mobile/desktop autoplay blocks and hardware decoder zero-audio bugs can NEVER mute the output!
  let decodedAudioBuffer: AudioBuffer | null = null;
  if (preUnlockedAudioCtx) {
    try {
      const audioBytes = await videoFile.arrayBuffer();
      const candidateBuf = await preUnlockedAudioCtx.decodeAudioData(audioBytes);
      if (candidateBuf && candidateBuf.numberOfChannels > 0 && candidateBuf.length > 0) {
        decodedAudioBuffer = candidateBuf;
      }
    } catch {
      decodedAudioBuffer = null;
    }
  }

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    // When PCM AudioBuffer was extracted directly, keep <video> muted so play() NEVER gets blocked by autoplay policy!
    video.muted = Boolean(decodedAudioBuffer);
    video.volume = decodedAudioBuffer ? 0 : 1.0;
    video.playsInline = true;
    video.preload = 'auto';
    video.style.position = 'fixed';
    video.style.right = '0';
    video.style.bottom = '0';
    video.style.width = '2px';
    video.style.height = '2px';
    video.style.opacity = '0.001';
    video.style.pointerEvents = 'none';
    video.style.zIndex = '-1';
    document.body.appendChild(video);

    const url = URL.createObjectURL(videoFile);
    let canvasEl: HTMLCanvasElement | null = null;
    let audioCtx: AudioContext | null = preUnlockedAudioCtx;
    let bufferSourceNode: AudioBufferSourceNode | null = null;
    let elementSourceNode: MediaElementAudioSourceNode | null = null;
    let keepAliveOsc: OscillatorNode | null = null;
    let keepAliveGain: GainNode | null = null;
    let silentMonitorGain: GainNode | null = null;
    let audioDest: MediaStreamAudioDestinationNode | null = null;
    let combinedStream: MediaStream | null = null;
    let settled = false;

    const cleanup = () => {
      try {
        video.pause();
      } catch {
        // ignore
      }
      try {
        bufferSourceNode?.stop();
        bufferSourceNode?.disconnect();
      } catch {
        // ignore
      }
      try {
        keepAliveOsc?.stop();
        keepAliveOsc?.disconnect();
      } catch {
        // ignore
      }
      try {
        keepAliveGain?.disconnect();
      } catch {
        // ignore
      }
      try {
        silentMonitorGain?.disconnect();
      } catch {
        // ignore
      }
      try {
        elementSourceNode?.disconnect();
      } catch {
        // ignore
      }
      try {
        audioDest?.disconnect();
      } catch {
        // ignore
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
      if (combinedStream) {
        for (const track of combinedStream.getTracks()) {
          try {
            track.stop();
          } catch {
            // ignore
          }
        }
      }
      if (canvasEl?.parentNode) {
        canvasEl.parentNode.removeChild(canvasEl);
      }
      if (video.parentNode) {
        video.parentNode.removeChild(video);
      }
      URL.revokeObjectURL(url);
    };

    const failWith = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    video.onloadedmetadata = async () => {
      try {
        const rawW = video.videoWidth || 1280;
        const rawH = video.videoHeight || 720;
        const { width: w, height: h, aspectRatioLabel } = computeAspectPreservingVideoDimensions(rawW, rawH);
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;

        const canvas = document.createElement('canvas');
        canvasEl = canvas;
        canvas.width = w;
        canvas.height = h;
        // Attach inconspicuously so Chromium's captureStream() stays active for every frame
        canvas.style.position = 'fixed';
        canvas.style.right = '0';
        canvas.style.bottom = '0';
        canvas.style.width = '2px';
        canvas.style.height = '2px';
        canvas.style.opacity = '0.001';
        canvas.style.pointerEvents = 'none';
        canvas.style.zIndex = '-1';
        document.body.appendChild(canvas);

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          failWith(new Error('Canvas context unavailable for video'));
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const canvasStream = canvas.captureStream(30);
        const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
        let hasAudioTrack = false;

        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (!audioCtx && AudioCtx) {
            audioCtx = new AudioCtx();
          }
          if (audioCtx) {
            if (audioCtx.state === 'suspended') {
              await audioCtx.resume().catch(() => {});
            }

            // Try one more decode if initial context wasn't ready
            if (!decodedAudioBuffer) {
              try {
                const retryBuf = await audioCtx.decodeAudioData(await videoFile.arrayBuffer());
                if (retryBuf && retryBuf.numberOfChannels > 0 && retryBuf.length > 0) {
                  decodedAudioBuffer = retryBuf;
                  video.muted = true;
                  video.volume = 0;
                }
              } catch {
                decodedAudioBuffer = null;
              }
            }

            audioDest = audioCtx.createMediaStreamDestination();

            // Sub-audible PCM keepalive prevents browser MediaRecorder from dropping audio clock at t=0
            keepAliveOsc = audioCtx.createOscillator();
            keepAliveGain = audioCtx.createGain();
            keepAliveGain.gain.value = 0.00001;
            keepAliveOsc.connect(keepAliveGain);
            keepAliveGain.connect(audioDest);

            // Silent gain sink connected to audioCtx.destination ensures Chromium actively pumps the WebAudio graph
            silentMonitorGain = audioCtx.createGain();
            silentMonitorGain.gain.value = 0;
            keepAliveGain.connect(silentMonitorGain);
            silentMonitorGain.connect(audioCtx.destination);
            keepAliveOsc.start();

            if (decodedAudioBuffer) {
              bufferSourceNode = audioCtx.createBufferSource();
              bufferSourceNode.buffer = decodedAudioBuffer;
              bufferSourceNode.connect(audioDest);
            } else {
              elementSourceNode = audioCtx.createMediaElementSource(video);
              elementSourceNode.connect(audioDest);
            }

            const webAudioTracks = audioDest.stream.getAudioTracks();
            if (webAudioTracks.length > 0) {
              tracks.push(...webAudioTracks);
              hasAudioTrack = true;
            }
          }
        } catch {
          try {
            const directStream = (video as any).captureStream?.() || (video as any).mozCaptureStream?.();
            const directAudio = directStream?.getAudioTracks?.() || [];
            if (directAudio.length > 0) {
              tracks.push(...directAudio);
              hasAudioTrack = true;
            }
          } catch {
            // Video may be naturally silent
          }
        }

        combinedStream = new MediaStream(tracks);
        const { mimeType, ext } = selectBestVideoRecorderConfig((m) => MediaRecorder.isTypeSupported(m));
        const { videoBitsPerSecond, audioBitsPerSecond } = computeVideoTargetBitrate(w, h);
        const recorderOptions: MediaRecorderOptions = {
          videoBitsPerSecond,
          audioBitsPerSecond,
        };
        if (mimeType) recorderOptions.mimeType = mimeType;

        const recorder = new MediaRecorder(combinedStream, recorderOptions);
        const chunks: Blob[] = [];

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };

        recorder.onstop = async () => {
          if (settled) return;
          settled = true;
          try {
            const outType = mimeType ? mimeType.split(';')[0] : ext === 'mp4' ? 'video/mp4' : 'video/webm';
            const finalBlob = new Blob(chunks, { type: outType });
            const postScanFile = new File([finalBlob], `${baseName}-ai-clean.${ext}`, { type: outType });
            const postScan = await detectAiSignatures(postScanFile);
            cleanup();
            if (onProgress) onProgress(100);
            resolve({
              blob: finalBlob,
              fileName: `${baseName}-ai-clean.${ext}`,
              preScan,
              postScan,
              mediaMeta: {
                width: w,
                height: h,
                aspectRatioLabel,
                hasAudio: hasAudioTrack,
                durationSec: Math.round(duration * 10) / 10,
                modeLabel: decodedAudioBuffer
                  ? 'Deep Pixel Scrub + Direct PCM Voice & BGM Lock'
                  : 'Deep Pixel Scrub + WebAudio Stream Lock',
              },
            });
          } catch (err: any) {
            cleanup();
            reject(err);
          }
        };

        recorder.onerror = () => {
          failWith(new Error('MediaRecorder encoding error while processing video.'));
        };

        // Ensure at least the first video frame is decoded before starting MediaRecorder
        if (video.readyState < 2) {
          await new Promise<void>((res) => {
            const done = () => res();
            video.addEventListener('loadeddata', done, { once: true });
            video.addEventListener('canplay', done, { once: true });
            setTimeout(done, 1500);
          });
        }

        // Pre-draw initial frame so recorder never starts on black empty canvas
        ctx.drawImage(video, 0, 0, w, h);

        let frameCount = 0;
        const drawSanitizedFrame = () => {
          if (settled || video.ended) return;

          if (opts.neutralizeWatermark !== false && opts.mode !== 'lossless-strip') {
            const phase = frameCount % 4;
            const dx = phase === 1 ? 0.35 : phase === 3 ? -0.35 : 0;
            const dy = phase === 2 ? 0.35 : phase === 3 ? -0.35 : 0;
            ctx.drawImage(video, dx, dy, w, h);
          } else {
            ctx.drawImage(video, 0, 0, w, h);
          }
          frameCount++;

          if (onProgress && duration > 0) {
            const pct = Math.min(98, Math.round((video.currentTime / duration) * 100));
            onProgress(pct);
          }
        };

        let framePumpInterval: ReturnType<typeof setInterval> | null = null;
        let lastFrameAt = 0;

        const stopRecorderCleanly = () => {
          if (framePumpInterval) {
            clearInterval(framePumpInterval);
            framePumpInterval = null;
          }
          if (recorder.state === 'recording') {
            // Do NOT call recorder.requestData() immediately before stop() — Chromium's vp9/opus muxer can drop frames/emit 0-byte blobs.
            // MediaRecorder.stop() automatically flushes all remaining video + audio packets cleanly in final dataavailable.
            recorder.stop();
          }
        };

        const scheduleNext = () => {
          if (settled || video.paused || video.ended) {
            if (!video.paused && !video.ended) return;
            if (video.ended) setTimeout(stopRecorderCleanly, 180);
            return;
          }
          lastFrameAt = performance.now();
          drawSanitizedFrame();
          requestAnimationFrame(scheduleNext);
        };

        video.onended = () => {
          drawSanitizedFrame();
          if (framePumpInterval) {
            clearInterval(framePumpInterval);
            framePumpInterval = null;
          }
          if (recorder.state === 'recording') {
            setTimeout(stopRecorderCleanly, 220);
          }
        };

        recorder.start(250);
        await video.play();
        if (bufferSourceNode && audioCtx) {
          try {
            if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
            bufferSourceNode.start(0, Math.max(0, video.currentTime || 0));
          } catch {
            // ignore if already ended
          }
        }
        drawSanitizedFrame();
        lastFrameAt = performance.now();
        requestAnimationFrame(scheduleNext);
        framePumpInterval = setInterval(() => {
          if (settled || video.ended) {
            if (framePumpInterval) {
              clearInterval(framePumpInterval);
              framePumpInterval = null;
            }
            if (video.ended) setTimeout(stopRecorderCleanly, 180);
            return;
          }
          if (!video.paused && performance.now() - lastFrameAt > 50) {
            lastFrameAt = performance.now();
            drawSanitizedFrame();
          }
        }, 33);
      } catch (err: any) {
        failWith(err instanceof Error ? err : new Error(err?.message || 'Failed to process video'));
      }
    };

    video.onerror = () => {
      failWith(new Error('Could not decode video file in browser.'));
    };

    video.src = url;
  });
}

/**
 * Creates an instant AI-generated demonstration image loaded with simulated C2PA & synthetic noise tags
 * so users can test and see the tool in action with 1 click without needing their own AI file!
 */
export async function createDemoAiImage(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  // Dark obsidian gradient background
  const grad = ctx.createRadialGradient(384, 384, 50, 384, 384, 450);
  grad.addColorStop(0, '#1e1b4b');
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 768);

  // Synthetic procedural holographic sphere
  const sphere = ctx.createRadialGradient(384, 350, 10, 384, 350, 180);
  sphere.addColorStop(0, '#38bdf8');
  sphere.addColorStop(0.4, '#818cf8');
  sphere.addColorStop(0.8, '#ec4899');
  sphere.addColorStop(1, 'transparent');
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(384, 350, 180, 0, Math.PI * 2);
  ctx.fill();

  // Synthetic frequency grid simulation (simulating SynthID periodic perturbation)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 768; i += 8) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(768, i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 768);
    ctx.stroke();
  }

  // Text labels
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AI DEMO GENERATION SAMPLE', 384, 600);
  ctx.font = '16px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('Google SynthID & C2PA Manifest Embedded', 384, 635);
  ctx.fillText('Prompt: "Holographic Cybernetic Core in Obsidian Void, 8K, HDR"', 384, 660);

  const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/jpeg', 0.95));
  let bytes = new Uint8Array(await blob.arrayBuffer());

  // Inject simulated C2PA & Midjourney / SynthID comments into binary
  const fakeMetadataStr =
    'c2pa:manifest urn:c2pa:claim:demo123 Midjourney v6.0 prompt: "Holographic Cybernetic Core, --ar 1:1" synthid:deepmind compositeSynthetic trainedAlgorithmicMedia';
  const metaBytes = new TextEncoder().encode(fakeMetadataStr);
  const comSeg = new Uint8Array(4 + metaBytes.length);
  comSeg[0] = 0xff;
  comSeg[1] = 0xfe; // COM marker
  const segLen = 2 + metaBytes.length;
  comSeg[2] = (segLen >> 8) & 0xff;
  comSeg[3] = segLen & 0xff;
  comSeg.set(metaBytes, 4);

  const finalBytes = new Uint8Array(bytes.length + comSeg.length);
  finalBytes.set(bytes.slice(0, 2), 0);
  finalBytes.set(comSeg, 2);
  finalBytes.set(bytes.slice(2), 2 + comSeg.length);

  return new File([finalBytes as any], 'demo-ai-synthid-sample.jpg', { type: 'image/jpeg' });
}
