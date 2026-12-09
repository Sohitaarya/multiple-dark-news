import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectAiSignaturesFromBytes,
  stripJpegMetadataBinary,
  stripPngMetadataBinary,
  stripMp4MetadataBinary,
  stripWebmMetadataBinary,
  computeAspectPreservingVideoDimensions,
  computeVideoTargetBitrate,
  selectBestVideoRecorderConfig,
  detectVideoContainerByMagicBytes,
  computeAudioBufferRms,
  neutralizeWatermarkPixels,
  buildCameraExifApp1,
  injectCameraExifIntoJpeg,
  CAMERA_PROFILES,
} from '../services/synthidEngine';

test('detectAiSignaturesFromBytes flags C2PA and prompt signatures', () => {
  const fakeAiText = 'C2PA:manifest JUMBF urn:c2pa:claim Midjourney v6.0 prompt: "A cyberpunk city" parameters Steps: 25 Sampler: DPM++ 2M';
  const bytes = new TextEncoder().encode(fakeAiText);
  const result = detectAiSignaturesFromBytes(bytes, 'test-image.jpg');

  assert.equal(result.isClean, false);
  assert.ok(result.riskScore > 50, `Expected riskScore > 50, got ${result.riskScore}`);
  assert.equal(result.hasC2pa, true);
  assert.equal(result.hasPrompts, true);
  assert.ok(result.signatures.length >= 2);
});

test('detectAiSignaturesFromBytes identifies clean standard media', () => {
  const cleanBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const result = detectAiSignaturesFromBytes(cleanBytes, 'camera-photo.jpg');

  assert.equal(result.isClean, true);
  assert.equal(result.riskScore, 0);
  assert.equal(result.riskLevel, 'CLEAN');
  assert.equal(result.hasC2pa, false);
});

test('stripJpegMetadataBinary removes COM and metadata segments', () => {
  // Construct dummy JPEG with APP1 (EXIF) and COM segment
  const comment = new TextEncoder().encode('synthid deepmind prompt text');
  const comSeg = new Uint8Array([0xff, 0xfe, 0x00, comment.length + 2, ...comment]);
  const soi = new Uint8Array([0xff, 0xd8]);
  const app0 = new Uint8Array([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]);
  const sos = new Uint8Array([0xff, 0xda, 0x00, 0x04, 0x00, 0x00, 0x11, 0x22, 0x33, 0xff, 0xd9]);

  const rawJpeg = new Uint8Array(soi.length + comSeg.length + app0.length + sos.length);
  let off = 0;
  rawJpeg.set(soi, off); off += soi.length;
  rawJpeg.set(comSeg, off); off += comSeg.length;
  rawJpeg.set(app0, off); off += app0.length;
  rawJpeg.set(sos, off);

  const stripped = stripJpegMetadataBinary(rawJpeg);
  const text = new TextDecoder().decode(stripped);
  assert.ok(!text.includes('synthid deepmind'));
  assert.equal(stripped[0], 0xff);
  assert.equal(stripped[1], 0xd8);
});

test('stripPngMetadataBinary strips tEXt chunks and keeps IHDR/IDAT/IEND', () => {
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  // IHDR (13 bytes payload + 12 frame = 25 bytes)
  const ihdr = [0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 0x90, 0x77, 0x53, 0xde];
  // tEXt with prompt
  const textChunk = [0x00, 0x00, 0x00, 0x06, 0x74, 0x45, 0x58, 0x74, 0x50, 0x72, 0x6f, 0x6d, 0x70, 0x74, 0x00, 0x00, 0x00, 0x00];
  // IEND
  const iend = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];

  const rawPng = new Uint8Array([...pngSig, ...ihdr, ...textChunk, ...iend]);
  const stripped = stripPngMetadataBinary(rawPng);
  const text = new TextDecoder().decode(stripped);
  assert.ok(!text.includes('tEXt'));
  assert.ok(text.includes('IHDR'));
  assert.ok(text.includes('IEND'));
});

test('neutralizeWatermarkPixels scatters high-frequency patterns while keeping pixel bounds valid', () => {
  const width = 16;
  const height = 16;
  const buffer = new Uint8ClampedArray(width * height * 4);
  // Fill with simulated periodic high-frequency watermark noise
  for (let i = 0; i < buffer.length; i += 4) {
    buffer[i] = (i % 8 === 0) ? 200 : 150;     // R
    buffer[i + 1] = 120;                       // G
    buffer[i + 2] = (i % 16 === 0) ? 220 : 140; // B (SynthID chroma)
    buffer[i + 3] = 255;                       // A
  }

  const dummyImageData = {
    width,
    height,
    data: buffer,
    colorSpace: 'srgb' as PredefinedColorSpace,
  } as ImageData;

  const { cleanedData, diffData } = neutralizeWatermarkPixels(dummyImageData, 80, true, 0.015);

  assert.equal(cleanedData.width, width);
  assert.equal(cleanedData.height, height);
  assert.equal(diffData.width, width);
  assert.equal(diffData.height, height);

  // Verify all channels remain strictly within [0, 255]
  for (let i = 0; i < cleanedData.data.length; i++) {
    const val = cleanedData.data[i];
    assert.ok(val >= 0 && val <= 255, `Pixel out of range: ${val}`);
  }
});

test('buildCameraExifApp1 generates a valid TIFF/EXIF APP1 segment', () => {
  const profile = CAMERA_PROFILES['apple-iphone-15-pro'];
  assert.ok(profile !== null);
  const app1 = buildCameraExifApp1(profile!);

  assert.equal(app1[0], 0xff);
  assert.equal(app1[1], 0xe1); // APP1
  const text = new TextDecoder().decode(app1);
  assert.ok(text.includes('Exif'));
  assert.ok(text.includes('Apple'));
  assert.ok(text.includes('iPhone 15 Pro'));
});

test('injectCameraExifIntoJpeg wraps clean JPEG with authentic camera tags', () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xd9]);
  const cloaked = injectCameraExifIntoJpeg(fakeJpeg, 'sony-a7-iv');

  assert.ok(cloaked.length > fakeJpeg.length);
  assert.equal(cloaked[0], 0xff);
  assert.equal(cloaked[1], 0xd8);
  const text = new TextDecoder().decode(cloaked);
  assert.ok(text.includes('SONY'));
  assert.ok(text.includes('ILCE-7M4'));
});

test('computeAspectPreservingVideoDimensions keeps portrait 9:16, 1:1, and 4K ratios intact with even dims', () => {
  const portrait = computeAspectPreservingVideoDimensions(1080, 1920);
  assert.equal(portrait.width, 1080);
  assert.equal(portrait.height, 1920);
  assert.equal(portrait.aspectRatioLabel, '9:16');

  const square = computeAspectPreservingVideoDimensions(1440, 1440);
  assert.equal(square.width, 1440);
  assert.equal(square.height, 1440);
  assert.equal(square.aspectRatioLabel, '1:1');

  const fourKPortrait = computeAspectPreservingVideoDimensions(2160, 3840);
  assert.equal(fourKPortrait.width, 2160);
  assert.equal(fourKPortrait.height, 3840);
  assert.equal(fourKPortrait.aspectRatioLabel, '9:16');

  const oversized = computeAspectPreservingVideoDimensions(4320, 7680, 3840);
  assert.equal(oversized.width, 2160);
  assert.equal(oversized.height, 3840);
  assert.equal(oversized.aspectRatioLabel, '9:16');

  const odd = computeAspectPreservingVideoDimensions(1081, 1921);
  assert.equal(odd.width % 2, 0);
  assert.equal(odd.height % 2, 0);
});

test('computeVideoTargetBitrate allocates adaptive high video bitrate and 192kbps audio', () => {
  const sd = computeVideoTargetBitrate(640, 480);
  assert.equal(sd.videoBitsPerSecond, 5_000_000);
  assert.equal(sd.audioBitsPerSecond, 192_000);

  const fhd = computeVideoTargetBitrate(1080, 1920);
  assert.equal(fhd.videoBitsPerSecond, 12_000_000);
  assert.equal(fhd.audioBitsPerSecond, 192_000);

  const uhd = computeVideoTargetBitrate(3840, 2160);
  assert.equal(uhd.videoBitsPerSecond, 20_000_000);
  assert.equal(uhd.audioBitsPerSecond, 192_000);
});

test('selectBestVideoRecorderConfig prioritizes Opus WebM over Chrome MP4 muxer, skips bare video/mp4, and keeps Safari AAC MP4 fallback', () => {
  const safariBehavior = selectBestVideoRecorderConfig((m) => m.includes('avc1') && m.includes('mp4a'));
  assert.equal(safariBehavior.ext, 'mp4');

  const chromeWithMp4Support = selectBestVideoRecorderConfig(
    (m) => m === 'video/mp4' || m === 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"' || m === 'video/webm; codecs="vp9,opus"'
  );
  assert.equal(chromeWithMp4Support.ext, 'webm');
  assert.ok(chromeWithMp4Support.mimeType.includes('opus'));

  const bareMp4Skipped = selectBestVideoRecorderConfig((m) => m === 'video/mp4' || m === 'video/webm; codecs="vp8,opus"');
  assert.equal(bareMp4Skipped.ext, 'webm');
});

test('detectVideoContainerByMagicBytes identifies MP4 and WebM headers even when MIME and extension are missing', () => {
  const mp4Header = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]); // ....ftypisom
  assert.equal(detectVideoContainerByMagicBytes(mp4Header, '', 'upload.bin'), 'mp4');

  const webmHeader = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01]);
  assert.equal(detectVideoContainerByMagicBytes(webmHeader, 'application/octet-stream', 'clip'), 'webm');

  assert.equal(detectVideoContainerByMagicBytes(new Uint8Array([0, 0, 0, 0]), 'video/quicktime', 'reel.mov'), 'mp4');
  assert.equal(detectVideoContainerByMagicBytes(new Uint8Array([0, 0, 0, 0]), 'video/x-msvideo', 'clip.avi'), 'other');
});

test('computeAudioBufferRms distinguishes silent vs unmuted voice/music signals', () => {
  const silent = new Float32Array(1024);
  assert.equal(computeAudioBufferRms([silent]), 0);

  const tone = new Float32Array(1024);
  for (let i = 0; i < tone.length; i++) {
    tone[i] = Math.sin((2 * Math.PI * i) / 32) * 0.5;
  }
  const rms = computeAudioBufferRms([tone]);
  assert.ok(rms > 0.3 && rms < 0.4, `Expected sine RMS ~0.35, got ${rms}`);
});

function makeMp4Box(type: string, payload: Uint8Array): Uint8Array {
  const size = 8 + payload.length;
  const out = new Uint8Array(size);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, size, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

test('stripMp4MetadataBinary scrubs C2PA/udta/uuid atoms in-place while preserving mdat offsets & audio/video data', () => {
  const ftyp = makeMp4Box('ftyp', new TextEncoder().encode('isom\x00\x00\x02\x00isommp41'));
  const mvhd = makeMp4Box('mvhd', new Uint8Array([0, 0, 0, 0, 1, 2, 3, 4]));
  const udta = makeMp4Box('udta', new TextEncoder().encode('c2pa urn:c2pa sora deepmind'));
  const moovPayload = new Uint8Array(mvhd.length + udta.length);
  moovPayload.set(mvhd, 0);
  moovPayload.set(udta, mvhd.length);
  const moov = makeMp4Box('moov', moovPayload);
  const mdatPayload = new Uint8Array([0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88]);
  const mdat = makeMp4Box('mdat', mdatPayload);

  const rawMp4 = new Uint8Array(ftyp.length + moov.length + mdat.length);
  let pos = 0;
  rawMp4.set(ftyp, pos); pos += ftyp.length;
  rawMp4.set(moov, pos); pos += moov.length;
  rawMp4.set(mdat, pos);

  const preScan = detectAiSignaturesFromBytes(rawMp4, 'ai-reel.mp4');
  assert.equal(preScan.isClean, false);
  assert.equal(preScan.hasC2pa, true);

  const stripped = stripMp4MetadataBinary(rawMp4);
  assert.equal(stripped.length, rawMp4.length); // Byte-offset preserving in-place rewrite
  assert.deepEqual(stripped.slice(rawMp4.length - mdat.length), mdat); // mdat frames & audio untouched

  const postScan = detectAiSignaturesFromBytes(stripped, 'clean-reel.mp4');
  assert.equal(postScan.isClean, true);
  assert.equal(postScan.riskScore, 0);
});

test('detectAiSignaturesFromBytes catches AI tags located in large video file trailers', () => {
  const huge = new Uint8Array(620_000);
  const trailer = new TextEncoder().encode('urn:c2pa JUMBF Sora OpenAI');
  huge.set(trailer, huge.length - trailer.length - 32);

  const scan = detectAiSignaturesFromBytes(huge, 'large-video.mp4');
  assert.equal(scan.isClean, false);
  assert.equal(scan.hasC2pa, true);
  assert.ok(scan.riskScore > 50);
});

test('stripMp4MetadataBinary also clears AI generator names inside mdia/hdlr and free atoms', () => {
  const ftyp = makeMp4Box('ftyp', new TextEncoder().encode('isom\x00\x00\x02\x00isommp41'));
  // hdlr payload: version+flags(4) + pre_defined(4) + handler_type(4) + reserved(12) = 24 bytes + name
  const hdlrHeader = new Uint8Array(24);
  hdlrHeader.set(new TextEncoder().encode('vide'), 8);
  const hdlrName = new TextEncoder().encode('Google DeepMind SynthID Veo\0');
  const hdlrPayload = new Uint8Array(24 + hdlrName.length);
  hdlrPayload.set(hdlrHeader, 0);
  hdlrPayload.set(hdlrName, 24);
  const hdlr = makeMp4Box('hdlr', hdlrPayload);
  const mdia = makeMp4Box('mdia', hdlr);
  const trak = makeMp4Box('trak', mdia);
  const moov = makeMp4Box('moov', trak);
  const freeBox = makeMp4Box('free', new TextEncoder().encode('c2pa trainedAlgorithmicMedia'));

  const rawMp4 = new Uint8Array(ftyp.length + moov.length + freeBox.length);
  let pos = 0;
  rawMp4.set(ftyp, pos); pos += ftyp.length;
  rawMp4.set(moov, pos); pos += moov.length;
  rawMp4.set(freeBox, pos);

  assert.equal(detectAiSignaturesFromBytes(rawMp4, 'veo.mp4').isClean, false);
  const cleaned = stripMp4MetadataBinary(rawMp4);
  assert.equal(cleaned.length, rawMp4.length);
  assert.equal(detectAiSignaturesFromBytes(cleaned, 'clean.mp4').isClean, true);
});

test('stripWebmMetadataBinary purges WritingApp/MuxingApp AI tags while keeping Cluster video/audio frames bit-exact', () => {
  const ebmlBody = new Uint8Array([0x42, 0x86, 0x81, 0x01]);
  const writingPayload = new TextEncoder().encode('Google-DeepMind-Veo-SynthID');
  // WritingApp ID: 0x57 0x41, size VINT (0x80 | len)
  const writingElem = new Uint8Array([0x57, 0x41, 0x80 | writingPayload.length, ...writingPayload]);
  // Info ID: 0x15 0x49 0xA9 0x66
  const infoElem = new Uint8Array([0x15, 0x49, 0xa9, 0x66, 0x80 | writingElem.length, ...writingElem]);
  // Cluster ID: 0x1F 0x43 0xB6 0x75 + simulated Opus audio & VP9 frame bytes
  const clusterPayload = new Uint8Array([0xe7, 0x81, 0x00, 0xa3, 0x84, 0xaa, 0xbb, 0xcc, 0xdd]);
  const clusterElem = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x80 | clusterPayload.length, ...clusterPayload]);

  const segPayloadLen = infoElem.length + clusterElem.length;
  const webm = new Uint8Array(
    4 + 1 + ebmlBody.length + 4 + 1 + segPayloadLen
  );
  let p = 0;
  webm.set([0x1a, 0x45, 0xdf, 0xa3, 0x80 | ebmlBody.length, ...ebmlBody], p);
  p += 5 + ebmlBody.length;
  webm.set([0x18, 0x53, 0x80, 0x67, 0x80 | segPayloadLen], p);
  p += 5;
  webm.set(infoElem, p);
  p += infoElem.length;
  const clusterOffset = p;
  webm.set(clusterElem, p);

  assert.equal(detectAiSignaturesFromBytes(webm, 'veo.webm').isClean, false);
  const cleaned = stripWebmMetadataBinary(webm);
  assert.equal(cleaned.length, webm.length);
  assert.deepEqual(cleaned.slice(clusterOffset), clusterElem); // Cluster frames & audio untouched!
  assert.equal(detectAiSignaturesFromBytes(cleaned, 'clean.webm').isClean, true);
});

test('stripWebmMetadataBinary converts Tags master containers into valid EBML Void (0xEC) boxes', () => {
  const ebmlBody = new Uint8Array([0x42, 0x86, 0x81, 0x01]);
  const tagPayload = new TextEncoder().encode('Google DeepMind SynthID c2pa');
  // Tags master ID: 0x12 0x54 0xC3 0x67
  const tagsElem = new Uint8Array([0x12, 0x54, 0xc3, 0x67, 0x80 | tagPayload.length, ...tagPayload]);
  const clusterPayload = new Uint8Array([0xe7, 0x81, 0x00, 0xa3, 0x84, 0x01, 0x02, 0x03, 0x04]);
  const clusterElem = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x80 | clusterPayload.length, ...clusterPayload]);

  const segPayloadLen = tagsElem.length + clusterElem.length;
  const webm = new Uint8Array(4 + 1 + ebmlBody.length + 4 + 1 + segPayloadLen);
  let p = 0;
  webm.set([0x1a, 0x45, 0xdf, 0xa3, 0x80 | ebmlBody.length, ...ebmlBody], p);
  p += 5 + ebmlBody.length;
  webm.set([0x18, 0x53, 0x80, 0x67, 0x80 | segPayloadLen], p);
  p += 5;
  const tagsOffset = p;
  webm.set(tagsElem, p);
  p += tagsElem.length;
  const clusterOffset = p;
  webm.set(clusterElem, p);

  assert.equal(detectAiSignaturesFromBytes(webm, 'ai-tags.webm').isClean, false);
  const cleaned = stripWebmMetadataBinary(webm);
  assert.equal(cleaned.length, webm.length);
  // Void element (0xEC) + 1-byte size matching exact original tagsElem byte span
  assert.equal(cleaned[tagsOffset], 0xec);
  assert.equal(cleaned[tagsOffset + 1], 0x80 | (tagsElem.length - 2));
  assert.deepEqual(cleaned.slice(clusterOffset), clusterElem);
  assert.equal(detectAiSignaturesFromBytes(cleaned, 'clean.webm').isClean, true);
});

