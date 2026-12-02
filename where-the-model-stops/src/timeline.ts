import { Easing, interpolate } from "remotion";
import layers from "./layers.json";

export const FPS = 30;
export const DURATION = 600;
export const W = 1920;
export const H = 1080;

export const s = (sec: number) => Math.round(sec * FPS);

// Jaz's ease-out, and a slow in-out for camera travel
export const easeOut = Easing.bezier(0.2, 0.8, 0.1, 1);
export const travel = Easing.bezier(0.45, 0, 0.2, 1);
export const whip = Easing.bezier(0.7, 0, 0.2, 1);
export const placeEase = Easing.bezier(0.42, 0, 0.12, 1);

export const ramp = (f: number, a: number, b: number, from = 0, to = 1, ease = travel) =>
  interpolate(f, [a, b], [from, to], {
    easing: ease,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

export const PAD = layers.pad;
export const UP = layers.up;

// Camera: center (cx, cy) in source image px, z = output px per source px
export type Cam = { cx: number; cy: number; z: number };

type Key = { at: number; cam: Cam; ease?: (t: number) => number };

const KEYS: Key[] = [
  { at: 0, cam: { cx: 372, cy: 545, z: 2.5 } },
  { at: 3.62, cam: { cx: 318, cy: 600, z: 3.3 }, ease: Easing.bezier(0.3, 0, 0.6, 1) },
  { at: 4.42, cam: { cx: 890, cy: 650, z: 2.86 }, ease: whip },
  { at: 7.85, cam: { cx: 893, cy: 640, z: 2.95 }, ease: Easing.linear },
  { at: 9.25, cam: { cx: 619, cy: 578, z: 1.53 }, ease: travel },
  { at: 11.9, cam: { cx: 621, cy: 566, z: 1.62 }, ease: Easing.bezier(0.3, 0, 0.5, 1) },
  { at: 15.05, cam: { cx: 648, cy: 648, z: 2.5 }, ease: travel },
  { at: 16.4, cam: { cx: 600, cy: 1070, z: 1.78 }, ease: travel },
  { at: 17.2, cam: { cx: 600, cy: 1082, z: 1.8 }, ease: Easing.linear },
];

export const camera = (frame: number): Cam => {
  const t = frame / FPS;
  if (t <= KEYS[0].at) return KEYS[0].cam;
  for (let i = 1; i < KEYS.length; i++) {
    const a = KEYS[i - 1];
    const b = KEYS[i];
    if (t <= b.at) {
      const p = (b.ease ?? travel)((t - a.at) / (b.at - a.at));
      return {
        cx: a.cam.cx + (b.cam.cx - a.cam.cx) * p,
        cy: a.cam.cy + (b.cam.cy - a.cam.cy) * p,
        // zoom interpolates in log space so the push feels even
        z: Math.exp(Math.log(a.cam.z) + (Math.log(b.cam.z) - Math.log(a.cam.z)) * p),
      };
    }
  }
  return KEYS[KEYS.length - 1].cam;
};

// Horizontal camera speed in output px per frame, used for motion blur
export const panSpeed = (frame: number) => {
  const a = camera(frame - 0.5);
  const b = camera(frame + 0.5);
  return Math.abs(b.cx * b.z - a.cx * a.z);
};

// Project a source point to the screen, with a depth factor for parallax
// depth 0 sits on the structures, positive comes toward the lens
export const project = (cam: Cam, sx: number, sy: number, depth = 0) => {
  const z = cam.z * (1 + depth * 0.35);
  return {
    x: W / 2 + (sx - cam.cx) * z,
    y: H / 2 + (sy - cam.cy) * z,
    scale: z,
  };
};
