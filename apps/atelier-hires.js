// Atelier: source quality helpers (shared by the page and the Node tests).
// isLosslessTrack: an Audius track whose artist allows free download of a lossless original (WAV / FLAC / AIFF).
// parseAudioHeader: reads format, sample rate, bit depth and channels from the first bytes of a file.
'use strict';
function isLosslessTrack(t) {
  return !!(t && t.is_original_available && t.is_downloadable && !t.download_conditions && !(t.access && t.access.download === false) && /\.(wav|wave|flac|aif|aiff|aifc)$/i.test(t.orig_filename || ''));
}
function parseAudioHeader(b) {
  if (!b || b.length < 12) return null;
  const s4 = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]), le16 = (o) => b[o] | (b[o + 1] << 8), le32 = (o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const be16 = (o) => (b[o] << 8) | b[o + 1], be32 = (o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  if ((s4(0) === 'RIFF' || s4(0) === 'RF64') && s4(8) === 'WAVE') { // WAV: walk chunks to 'fmt '
    for (let o = 12; o + 8 <= b.length;) { const id = s4(o), n = le32(o + 4); if (id === 'fmt ' && o + 24 <= b.length) { let code = le16(o + 8); if (code === 0xfffe && n >= 40 && o + 34 <= b.length) code = le16(o + 32); /* WAVE_FORMAT_EXTENSIBLE: the real format is the SubFormat GUID's first two bytes */
        return { fmt: 'WAV', lossless: code === 1 || code === 3, ch: le16(o + 10), sr: le32(o + 12), bits: le16(o + 22), float: code === 3 }; }
      o += 8 + n + (n & 1); }
    return null; }
  if (s4(0) === 'fLaC' && b.length >= 26) { const o = 8; // STREAMINFO is the first metadata block: 20-bit rate, 3-bit channels−1, 5-bit bits−1
    const sr = (b[o + 10] << 12) | (b[o + 11] << 4) | (b[o + 12] >> 4), ch = ((b[o + 12] >> 1) & 7) + 1, bits = (((b[o + 12] & 1) << 4) | (b[o + 13] >> 4)) + 1;
    return { fmt: 'FLAC', lossless: true, ch, sr, bits }; }
  if (s4(0) === 'FORM' && (s4(8) === 'AIFF' || s4(8) === 'AIFC')) { // AIFF: COMM chunk with an 80-bit extended sample rate
    for (let o = 12; o + 8 <= b.length;) { const id = s4(o), n = be32(o + 4); if (id === 'COMM' && o + 26 <= b.length) { const e = ((b[o + 16] & 0x7f) << 8) | b[o + 17], m = be32(o + 18) * 4294967296 + be32(o + 22);
        return { fmt: 'AIFF', lossless: s4(8) === 'AIFF' || (o + 30 <= b.length && /^(NONE|sowt|fl32|fl64|twos)$/.test(s4(o + 26))), ch: be16(o + 8), sr: Math.round(m * Math.pow(2, e - 16383 - 63)), bits: be16(o + 14) }; }
      o += 8 + n + (n & 1); }
    return null; }
  if ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { fmt: 'MP3', lossless: false };
  return null;
}
// a short quality line for the page
function describeSource(info, kind) {
  if (kind === 'stream') return 'Audius stream · MP3 320 kbps · 48 kHz';
  if (!info) return kind === 'file' ? 'File (format not recognised)' : '';
  if (!info.lossless) return `${info.fmt} (lossy)`;
  return `Lossless ${info.fmt} · ${info.float ? '32-bit float' : info.bits + '-bit'} · ${+(info.sr / 1000).toFixed(1)} kHz${info.ch && info.ch !== 2 ? ' · ' + info.ch + ' ch' : ''}`;
}
if (typeof module !== 'undefined') module.exports = { isLosslessTrack, parseAudioHeader, describeSource };
