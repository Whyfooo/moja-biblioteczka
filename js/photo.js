// Photos for the scanner: shrinking a file and the live camera. Drawing on a canvas writes the EXIF rotation into the pixels
// and drops the rest of EXIF, including the location.
import { ScanError } from './scanflow.js';

export const MAX_SIDE = 2048;
/** The Worker accepts 2 MiB. */
export const MAX_BYTES = 1_900_000;

/** Size after shrinking the longer side to `maxSide`. Never enlarges. */
export function fitSize(width, height, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** What to try until the file is small enough: quality goes down first, then the size. */
export const ATTEMPTS = [
  [MAX_SIDE, 0.85], [MAX_SIDE, 0.75], [MAX_SIDE, 0.65], [1600, 0.75], [1280, 0.7], [1024, 0.6],
].map(([maxSide, quality]) => ({ maxSide, quality }));

const toJpeg = (canvas, quality) => new Promise(resolve => { canvas.toBlob(resolve, 'image/jpeg', quality); });

/** `source` is anything a canvas can draw. Returns a JPEG blob. */
async function encode(source, sourceWidth, sourceHeight) {
  const canvas = document.createElement('canvas');
  for (const { maxSide, quality } of ATTEMPTS) {
    const { width, height } = fitSize(sourceWidth, sourceHeight, maxSide);
    if (canvas.width !== width || canvas.height !== height) {
      Object.assign(canvas, { width, height });
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.fillStyle = '#fff'; // JPEG has no transparency, a transparent PNG would turn black
      context.fillRect(0, 0, width, height);
      context.drawImage(source, 0, 0, width, height);
    }
    const blob = await toJpeg(canvas, quality);
    if (blob?.type !== 'image/jpeg') break;
    if (blob.size <= MAX_BYTES) return blob;
  }
  throw new ScanError('photo');
}

/** Photo file -> JPEG blob small enough for the Worker. */
export async function shrinkPhoto(file) {
  // Not createImageBitmap: Firefox 162 rejects JPEG files that start with EXIF. An <img> also applies the EXIF rotation.
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode().catch(() => { throw new ScanError('photo'); });
    return await encode(image, image.naturalWidth, image.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const hasCamera = () => Boolean(navigator.mediaDevices?.getUserMedia);

/** Starts the back camera. Returns { video, snap(), stop() }. The caller must call stop(), or the camera stays on. */
export async function openCamera() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1440 } },
    });
  } catch (error) {
    throw new ScanError(error.name === 'NotAllowedError' ? 'camera-denied' : 'camera');
  }
  const stop = () => stream.getTracks().forEach(track => track.stop());
  const video = document.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, srcObject: stream });
  try { await video.play(); } catch { stop(); throw new ScanError('camera'); }
  return {
    video,
    stop,
    async snap() {
      if (!video.videoWidth) throw new ScanError('camera');
      return encode(video, video.videoWidth, video.videoHeight);
    },
  };
}
