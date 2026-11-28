import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';

/**
 * In-canvas text label: a billboarded sprite whose texture is drawn with the
 * 2D canvas API (system font stack — no font file, no network). Replaces drei
 * <Html> inside rooms: Html creates a separate React root per label, and with
 * React 19 bursts of mounts/unmounts ("synchronously unmount a root while React
 * was already rendering") crashed the scene. Sprites are plain three.js objects.
 */

export type TextSpriteVariant = 'tag' | 'title' | 'sign';

interface TextSpriteProps {
  text: string;
  position?: [number, number, number];
  /** World-space height of the label in metres. */
  height?: number;
  variant?: TextSpriteVariant;
  color?: string;
  background?: string;
  /** Render on top of geometry (labels stay readable inside groups). */
  overlay?: boolean;
  /** Billboard toward the camera (sprite) or a flat plane (e.g. a wall sign). */
  billboard?: boolean;
}

const FONT = '"SF Pro Rounded", ui-rounded, "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
const STYLES: Record<TextSpriteVariant, { size: number; weight: number; padX: number; padY: number; radius: number; fg: string; bg: string; shadow: boolean }> = {
  tag: { size: 44, weight: 800, padX: 26, padY: 14, radius: 999, fg: '#2b2d42', bg: 'rgba(255,255,255,0.94)', shadow: true },
  title: { size: 64, weight: 900, padX: 36, padY: 20, radius: 28, fg: '#6a4cff', bg: 'rgba(255,255,255,0.97)', shadow: true },
  sign: { size: 72, weight: 900, padX: 44, padY: 24, radius: 18, fg: '#2b2d42', bg: '#fffaf0', shadow: false },
};

interface CachedTexture {
  texture: THREE.CanvasTexture;
  aspect: number;
  users: number;
}

const cache = new Map<string, CachedTexture>();

function acquire(text: string, variant: TextSpriteVariant, color?: string, background?: string): CachedTexture {
  const key = `${variant}|${color ?? ''}|${background ?? ''}|${text}`;
  const hit = cache.get(key);
  if (hit) {
    hit.users += 1;
    return hit;
  }
  const style = STYLES[variant];
  const scale = 2; // supersample for crisp text
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = `${style.weight} ${style.size}px ${FONT}`;
  const textWidth = Math.ceil(ctx.measureText(text).width);
  const width = textWidth + style.padX * 2;
  const height = style.size + style.padY * 2;
  canvas.width = width * scale;
  canvas.height = (height + (style.shadow ? 8 : 0)) * scale;
  ctx.scale(scale, scale);
  const r = Math.min(style.radius, height / 2);
  if (style.shadow) {
    ctx.shadowColor = 'rgba(43,45,66,0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
  }
  ctx.fillStyle = background ?? style.bg;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, r);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.font = `${style.weight} ${style.size}px ${FONT}`;
  ctx.fillStyle = color ?? style.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + style.size * 0.04);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const entry = { texture, aspect: canvas.width / canvas.height, users: 1 };
  cache.set(key, entry);
  return entry;
}

function release(text: string, variant: TextSpriteVariant, color?: string, background?: string) {
  const key = `${variant}|${color ?? ''}|${background ?? ''}|${text}`;
  const hit = cache.get(key);
  if (!hit) return;
  hit.users -= 1;
  if (hit.users <= 0) {
    hit.texture.dispose();
    cache.delete(key);
  }
}

export const TextSprite = memo(function TextSprite({
  text,
  position = [0, 0, 0],
  height = 0.28,
  variant = 'tag',
  color,
  background,
  overlay = true,
  billboard = true,
}: TextSpriteProps) {
  const entry = useMemo(() => acquire(text, variant, color, background), [text, variant, color, background]);
  useEffect(() => () => release(text, variant, color, background), [text, variant, color, background]);
  const width = height * entry.aspect;

  if (billboard) {
    return (
      <sprite position={position} scale={[width, height, 1]} renderOrder={overlay ? 999 : 0}>
        <spriteMaterial map={entry.texture} transparent depthTest={!overlay} depthWrite={false} toneMapped={false} />
      </sprite>
    );
  }
  return (
    <mesh position={position} renderOrder={overlay ? 999 : 0}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={entry.texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
});
