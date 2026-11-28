/** Grab ONE frame from the live <video>, downscaled + JPEG-compressed. Never stored; returned to the caller only. */
export function captureFrame(video: HTMLVideoElement | null, maxEdge = 896, quality = 0.72): { dataUrl: string; w: number; h: number } | null {
  if (!video || video.readyState < 2 || !video.videoWidth) return null;
  const k = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(video, 0, 0, w, h);
  return { dataUrl: c.toDataURL('image/jpeg', quality), w, h };
}
