import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, random, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/google-fonts/PlusJakartaSans";
import layers from "./layers.json";
import {
  Cam,
  FPS,
  H,
  PAD,
  UP,
  W,
  camera,
  easeOut,
  panSpeed,
  placeEase,
  project,
  ramp,
} from "./timeline";

const { fontFamily: jakarta } = loadFont("normal", { weights: ["500", "600", "700"], subsets: ["latin"] });
const helvetica = '"Helvetica Neue", Helvetica, Arial, sans-serif';

type LayerName = keyof typeof layers.layers;
const sec = (f: number) => f / FPS;

// source px to canvas px (layers are padded and upscaled)
const cv = (v: number) => (v + PAD) * UP;

// ---------------------------------------------------------------- world

const Layer: React.FC<{ name: LayerName; style?: React.CSSProperties }> = ({ name, style }) => {
  const b = layers.layers[name];
  return (
    <Img
      src={staticFile(`layers/${name}.png`)}
      style={{ position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h, ...style }}
    />
  );
};

// a group that shifts with parallax, in canvas px
const Depth: React.FC<{ cam: Cam; d: number; children: React.ReactNode; style?: React.CSSProperties }> = ({
  cam,
  d,
  children,
  style,
}) => {
  const ox = -(cam.cx - 619) * d * UP;
  const oy = -(cam.cy - 600) * d * 0.6 * UP;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        width: layers.canvas.w,
        height: layers.canvas.h,
        transform: `translate(${ox}px, ${oy}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

// ---------------------------------------------------------------- middle ground details (canvas space)

const MAP_DOTS: { x: number; y: number; from: number }[] = [
  { x: 600, y: 575, from: 12.0 },
  { x: 707.7, y: 544.3, from: 12.0 },
  { x: 621.7, y: 559.3, from: 12.0 },
  { x: 552, y: 534, from: 12.7 },
  { x: 742, y: 526, from: 13.3 },
  { x: 666, y: 571, from: 13.9 },
  { x: 760, y: 559, from: 14.4 },
];

const MapPulse: React.FC<{ f: number }> = ({ f }) => {
  const t = sec(f);
  if (t < 11.8) return null;
  return (
    <>
      {MAP_DOTS.map((d, i) => {
        const on = ramp(f, d.from * FPS, d.from * FPS + 8, 0, 1, easeOut);
        // pulses lock to the score's heartbeat, 12.25 s then every second
        const local = (t - 12.25 + (i % 3) * 0.12) % 1;
        const phase = local < 0 ? local + 1 : local;
        const r = 3 + phase * 17;
        const ringOpacity = (1 - phase) ** 1.6 * on;
        const core = (0.65 + 0.35 * Math.exp(-phase * 5)) * on;
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: "absolute",
                left: cv(d.x) - r * UP,
                top: cv(d.y) - r * UP,
                width: r * 2 * UP,
                height: r * 2 * UP,
                borderRadius: "50%",
                border: `${1.3 * UP}px solid rgba(255, 196, 140, ${ringOpacity * 0.85})`,
                mixBlendMode: "screen",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: cv(d.x) - 9 * UP,
                top: cv(d.y) - 9 * UP,
                width: 18 * UP,
                height: 18 * UP,
                borderRadius: "50%",
                background: `radial-gradient(circle, rgba(255,236,210,${core}) 0%, rgba(255,170,95,${core * 0.6}) 22%, rgba(255,140,60,0) 70%)`,
                mixBlendMode: "screen",
              }}
            />
          </React.Fragment>
        );
      })}
    </>
  );
};

// the live countdown replaces the printed digits with a matched glass patch
const Countdown: React.FC<{ f: number }> = ({ f }) => {
  const t = sec(f);
  // ticks land on the score's clicks at 12.75 s and every second after
  const ticks = Math.max(0, Math.min(5, Math.floor(t - 12.75) + 1));
  const into = t - (12.75 + (ticks - 1));
  const secs = 36 - ticks;
  const prev = secs + 1;
  const k = ticks > 0 ? Math.min(1, Math.max(0, into / 0.28)) : 1;
  const e = easeOut(k);
  const fontSize = 35 * UP;
  const box = { x0: 669, x1: 819, y0: 651, y1: 701 };
  const digit: React.CSSProperties = {
    fontFamily: helvetica,
    fontWeight: 500,
    fontSize,
    lineHeight: 1,
    color: "#f6efe9",
    fontVariantNumeric: "tabular-nums",
    letterSpacing: -0.5 * UP,
    textShadow: `0 0 ${3 * UP}px rgba(255,235,220,0.35)`,
    filter: `blur(${0.35 * UP}px)`,
  };
  return (
    <div
      style={{
        position: "absolute",
        left: cv(box.x0),
        top: cv(box.y0),
        width: (box.x1 - box.x0) * UP,
        height: (box.y1 - box.y0) * UP,
        background: "linear-gradient(90deg, #ad8672 0%, #9c7d73 45%, #846c72 100%)",
        WebkitMaskImage:
          "linear-gradient(90deg, transparent 0, #000 4%, #000 96%, transparent 100%), linear-gradient(180deg, transparent 0, #000 8%, #000 92%, transparent 100%)",
        WebkitMaskComposite: "source-in",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 0,
      }}
    >
      <div style={{ ...digit, display: "flex", transform: `translate(${1 * UP}px, ${0.5 * UP}px) scaleX(0.82)` }}>
        <span>02</span>
        <span style={{ padding: `0 ${7 * UP}px` }}>:</span>
        <span>14</span>
        <span style={{ padding: `0 ${7 * UP}px` }}>:</span>
        <span style={{ position: "relative", display: "inline-block", width: "1.12em", height: "1em" }}>
          {ticks > 0 && k < 1 ? (
            <span
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                opacity: 1 - e,
                transform: `translateY(${-e * 5 * UP}px)`,
              }}
            >
              {prev}
            </span>
          ) : null}
          <span
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              opacity: e,
              transform: `translateY(${(1 - e) * 5 * UP}px)`,
            }}
          >
            {secs}
          </span>
        </span>
      </div>
    </div>
  );
};

// new recommendations slide out from under the printed card
const RECS = [
  { at: 13.35, text: "Team forming near you", y: 0 },
  { at: 14.05, text: "Starts in 2 hours", y: 46 },
];

const RecCards: React.FC<{ f: number }> = ({ f }) => {
  // the printed card's bottom edge runs from (450, 806.7) to (686.7, 793.3)
  const angle = (Math.atan2(793.3 - 806.7, 686.7 - 450) * 180) / Math.PI;
  return (
    <div
      style={{
        position: "absolute",
        left: cv(452),
        top: cv(804),
        width: 230 * UP,
        height: 110 * UP,
        transform: `rotate(${angle}deg)`,
        transformOrigin: "0 0",
        overflow: "hidden",
      }}
    >
      {RECS.map((r, i) => {
        const k = ramp(f, r.at * FPS, r.at * FPS + 12, 0, 1, easeOut);
        if (k <= 0) return null;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: (8 + i * 6) * UP,
              top: (r.y + 6 - (1 - k) * 40) * UP,
              width: (196 - i * 12) * UP,
              height: 38 * UP,
              borderRadius: 8 * UP,
              background: "linear-gradient(90deg, #d9c2b7 0%, #e7cfc2 100%)",
              boxShadow: `0 ${2 * UP}px ${8 * UP}px rgba(60,35,25,0.28), inset 0 ${1 * UP}px 0 rgba(255,250,245,0.7)`,
              opacity: k,
              display: "flex",
              alignItems: "center",
              padding: `0 ${14 * UP}px`,
              fontFamily: helvetica,
              fontWeight: 500,
              fontSize: 13 * UP,
              color: "#4b3d38",
              whiteSpace: "nowrap",
              filter: `blur(${0.4 * UP}px)`,
            }}
          >
            {r.text}
          </div>
        );
      })}
    </div>
  );
};

// the empty search field waits, caret blinking
const Caret: React.FC<{ f: number }> = ({ f }) => {
  const t = sec(f);
  if (t < 4.2 || t > 9.5) return null;
  const on = Math.floor((t - 4.2) * 2) % 2 === 0 ? 1 : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: cv(972.5),
        top: cv(540),
        width: 1.3 * UP,
        height: 17 * UP,
        background: "#5b524f",
        opacity: on * 0.85,
      }}
    />
  );
};

// ---------------------------------------------------------------- motivation swarm (screen space)

const LABELS = ["+100", "+50", "LV.15", "+250", "+10", "x2", "LV.16", "+500", "+100", "Streak 7"];

type Kind = "chip" | "star" | "trophy";

const Swarm: React.FC<{ f: number; cam: Cam }> = ({ f, cam }) => {
  const t = sec(f);
  if (t > 4.6) return null;
  const N = 96;
  const items = [];
  for (let i = 0; i < N; i++) {
    const born = 0.25 + 3.3 * Math.sqrt(i / N);
    if (t < born) continue;
    const age = t - born;
    const rr = (k: string) => random(`${i}-${k}`);
    const spread = 0.25 + 0.75 * (born / 3.6);
    const kind: Kind = rr("k") < 0.42 ? "chip" : rr("k") < 0.8 ? "star" : "trophy";
    const depth = -0.15 + rr("d") * 1.35 * (0.4 + spread);
    // they pour out of the tower and spread until they reach the middle
    const sx = 170 + (rr("x") - 0.4) * 520 * spread;
    const sy = 600 + (rr("y") - 0.5) * 420 * spread - age * (14 + 22 * rr("v"));
    const p = project(cam, sx, sy, depth);
    const k = Math.min(1, age / 0.3);
    const e = easeOut(k);
    const fadeOut = ramp(f, 4.05 * FPS, 4.45 * FPS, 1, 0);
    const bob = Math.sin((t + rr("b") * 6) * 3.2) * 2.5;
    const size = p.scale * (kind === "chip" ? 15 + rr("s") * 6 : 12 + rr("s") * 10);
    const blur = depth > 0.85 ? (depth - 0.85) * 9 : depth < 0 ? -depth * 10 : 0;
    const flare = 0.8 + 0.2 * Math.sin(t * 9 + i);
    const common: React.CSSProperties = {
      position: "absolute",
      left: p.x,
      top: p.y + bob + (1 - e) * 8,
      transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * e})`,
      opacity: e * fadeOut,
      filter: `blur(${blur.toFixed(2)}px)`,
      willChange: "transform",
    };
    if (kind === "star") {
      items.push(
        <svg key={i} viewBox="-12 -12 24 24" width={size} height={size} style={common}>
          <path
            d="M0,-11 L3.2,-3.6 L11,-3.4 L4.9,1.7 L6.9,9.4 L0,5 L-6.9,9.4 L-4.9,1.7 L-11,-3.4 L-3.2,-3.6 Z"
            fill={`rgba(246, 226, 168, ${flare})`}
            style={{ filter: `drop-shadow(0 0 ${size * 0.25}px rgba(255,214,140,0.8))` }}
          />
        </svg>,
      );
      continue;
    }
    const isTrophy = kind === "trophy";
    items.push(
      <div
        key={i}
        style={{
          ...common,
          padding: isTrophy ? `${size * 0.35}px` : `${size * 0.28}px ${size * 0.55}px`,
          borderRadius: size * 0.32,
          background: "linear-gradient(180deg, rgba(158,128,222,0.9) 0%, rgba(104,78,170,0.9) 100%)",
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.5), 0 0 ${size * 0.9}px rgba(170,140,255,${0.45 * flare}), 0 ${size * 0.15}px ${size * 0.4}px rgba(40,20,70,0.35)`,
          color: "#fbf8ff",
          fontFamily: jakarta,
          fontWeight: 700,
          fontSize: size,
          lineHeight: 1,
          whiteSpace: "nowrap",
          display: "flex",
        }}
      >
        {isTrophy ? (
          <svg viewBox="0 0 24 24" width={size * 1.3} height={size * 1.3} fill="none" stroke="#fbf8ff" strokeWidth={2}>
            <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="rgba(255,255,255,0.9)" />
            <path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8" strokeLinecap="round" />
          </svg>
        ) : (
          LABELS[Math.floor(rr("l") * LABELS.length)]
        )}
      </div>,
    );
  }
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{items}</AbsoluteFill>;
};

// ---------------------------------------------------------------- dust in the light (screen space)

const Dust: React.FC<{ f: number; cam: Cam }> = ({ f, cam }) => {
  const t = sec(f);
  const warm = ramp(f, 9 * FPS, 12.5 * FPS, 0.25, 1) * ramp(f, 16.4 * FPS, 17.1 * FPS, 1, 0);
  const motes = [];
  for (let i = 0; i < 46; i++) {
    const rr = (k: string) => random(`dust-${i}-${k}`);
    const depth = 0.2 + rr("d") * 1.6;
    const sx = 360 + rr("x") * 560 + Math.sin(t * 0.3 + i) * 10;
    const sy = 300 + rr("y") * 700 - t * (2 + rr("v") * 5);
    const p = project(cam, sx, sy, depth);
    const size = (1.2 + rr("s") * 2.2) * p.scale * 0.6;
    const tw = 0.5 + 0.5 * Math.sin(t * (1 + rr("t") * 2) + i * 2);
    motes.push(
      <div
        key={i}
        style={{
          position: "absolute",
          left: p.x,
          top: p.y,
          width: size,
          height: size,
          borderRadius: "50%",
          background: "rgba(255, 226, 190, 1)",
          opacity: warm * (0.25 + 0.5 * tw) * (depth > 1.2 ? 0.6 : 1),
          filter: `blur(${(depth > 1.1 ? (depth - 1.1) * 6 : 0.4).toFixed(2)}px)`,
          mixBlendMode: "screen",
        }}
      />,
    );
  }
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{motes}</AbsoluteFill>;
};

// ---------------------------------------------------------------- grain

const Grain: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: 0.16, pointerEvents: "none" }}>
    <svg width={W} height={H}>
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={f % 97} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
  </AbsoluteFill>
);

// ---------------------------------------------------------------- title card

const TitleCard: React.FC<{ f: number }> = ({ f }) => {
  const enter = (at: number) => {
    const k = ramp(f, at * FPS, at * FPS + 12, 0, 1, easeOut);
    return { opacity: k, transform: `translateY(${(1 - k) * 8}px)` };
  };
  const ground = ramp(f, 16.75 * FPS, 17.35 * FPS, 0, 1, Easing2);
  if (ground <= 0) return null;
  return (
    <AbsoluteFill style={{ background: `rgba(28, 26, 23, ${ground})`, alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div
          style={{
            fontFamily: jakarta,
            fontWeight: 500,
            fontSize: 48,
            lineHeight: 1.3,
            letterSpacing: -0.6,
            color: "#FAF9F7",
            textWrap: "balance",
          }}
        >
          <div style={enter(17.3)}>AI generates the possibilities.</div>
          <div style={enter(17.85)}>The designer decides what matters.</div>
        </div>
        <div style={{ height: 64 }} />
        <div style={{ ...enter(18.6), fontFamily: jakarta, fontWeight: 600, fontSize: 28, color: "#FAF9F7", opacity: enter(18.6).opacity * 0.92 }}>
          Where the Model Stops
        </div>
        <div style={{ height: 8 }} />
        <div style={{ ...enter(18.75), fontFamily: helvetica, fontSize: 20, color: "#FAF9F7", opacity: enter(18.75).opacity * 0.56 }}>
          Jazlynn Kurniandra
        </div>
      </div>
    </AbsoluteFill>
  );
};

function Easing2(t: number) {
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------- film

export const Film: React.FC = () => {
  const f = useCurrentFrame();
  const t = sec(f);
  const cam = camera(f);
  const k = cam.z / UP;

  // world transform: put source point (cx, cy) at screen center
  const tx = W / 2 - cv(cam.cx) * k;
  const ty = H / 2 - cv(cam.cy) * k;

  // grading per movement
  const sat =
    t < 3.62
      ? interpolate(t, [0, 3.62], [1.08, 1.35])
      : t < 4.42
        ? ramp(f, 3.62 * FPS, 4.42 * FPS, 1.35, 0.22)
        : t < 8.0
          ? interpolate(t, [4.42, 8.0], [0.22, 0.16])
          : ramp(f, 8.0 * FPS, 9.6 * FPS, 0.16, 1.0) + ramp(f, 12 * FPS, 13.5 * FPS, 0, 0.08);
  const contrast = 1 - 0.1 * ramp(f, 3.8 * FPS, 4.6 * FPS) * (1 - ramp(f, 8 * FPS, 9.4 * FPS));
  const bright =
    1 +
    0.05 * ramp(f, 0, 3.6 * FPS) * (1 - ramp(f, 3.7 * FPS, 4.3 * FPS)) -
    0.05 * ramp(f, 4 * FPS, 7.9 * FPS) * (1 - ramp(f, 8 * FPS, 9.4 * FPS));

  // isolation of the hand and the middle
  const isolate = ramp(f, 8.9 * FPS, 10.1 * FPS);

  // hand travel: down along the arm from the upper right, then a small seat
  const handK = ramp(f, 8.95 * FPS, 10.9 * FPS, 0, 1, placeEase);
  const seat = Math.sin(Math.PI * ramp(f, 10.88 * FPS, 11.3 * FPS, 0, 1, (x) => x)) * 2.2;
  const handX = (1 - handK) * 230;
  const handY = -(1 - handK) * 470 + seat;
  const handShown = t >= 8.9;

  // the arch seats: light runs through the middle
  const placed = t >= 10.9 ? Math.exp(-(t - 10.9) * 2.4) : 0;
  const illum = ramp(f, 11.9 * FPS, 13.2 * FPS);
  const breathe = 0.92 + 0.08 * Math.sin(t * 2.2);
  const centerFilter = `brightness(${1 + 0.16 * placed + 0.1 * illum}) saturate(${1 + 0.1 * illum})`;

  // gamified heat
  const heat = ramp(f, 0.2 * FPS, 3.6 * FPS, 0, 1, (x) => x * x) * (1 - ramp(f, 3.65 * FPS, 4.3 * FPS));
  const flicker = 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 5.3);

  // ink on the floor
  const inkC = ramp(f, 15.55 * FPS, 16.15 * FPS, 0, 1, easeOut);
  const inkS = ramp(f, 15.95 * FPS, 16.55 * FPS, 0, 1, easeOut);

  // motion blur on the whip pan
  const blurX = t > 3.55 && t < 4.5 ? Math.min(28, panSpeed(f) * 0.32) : 0;

  const spotX = project(cam, 632, 600).x;
  const spotY = project(cam, 632, 600).y;
  const spot = isolate * (1 - 0.5 * ramp(f, 15.1 * FPS, 16.4 * FPS));

  const fadeIn = ramp(f, 0, 15, 1, 0, easeOut);

  return (
    <AbsoluteFill style={{ background: "#1C1A17", overflow: "hidden" }}>
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="mb" x="-5%" y="0" width="110%" height="100%">
          <feGaussianBlur stdDeviation={`${blurX.toFixed(2)} 0`} />
        </filter>
      </svg>

      <AbsoluteFill
        style={{
          filter: `${blurX > 0.4 ? "url(#mb) " : ""}saturate(${sat.toFixed(3)}) contrast(${contrast.toFixed(3)}) brightness(${bright.toFixed(3)})`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: layers.canvas.w,
            height: layers.canvas.h,
            transformOrigin: "0 0",
            transform: `translate(${tx}px, ${ty}px) scale(${k})`,
          }}
        >
          <Depth cam={cam} d={-0.04}>
            <Img src={staticFile("layers/plate.jpg")} style={{ position: "absolute", left: 0, top: 0, width: layers.canvas.w, height: layers.canvas.h }} />
            <Layer name="ink-center" style={{ opacity: inkC, transform: `translateY(${(1 - inkC) * 10}px)` }} />
            <Layer name="ink-left" style={{ opacity: inkS, transform: `translateY(${(1 - inkS) * 10}px)` }} />
            <Layer name="ink-right" style={{ opacity: inkS, transform: `translateY(${(1 - inkS) * 10}px)` }} />
          </Depth>
          <Depth cam={cam} d={0}>
            <Layer
              name="left"
              style={{ filter: `brightness(${1 + 0.12 * heat * flicker})` }}
            />
            <Layer name="right" />
            <Caret f={f} />
          </Depth>
          <Depth cam={cam} d={0.012}>
            <Layer name="center" style={{ filter: centerFilter }} />
            <Countdown f={f} />
            <MapPulse f={f} />
            <RecCards f={f} />
          </Depth>
          {handShown ? (
            <Depth cam={cam} d={0.05}>
              <div style={{ position: "absolute", inset: 0, transform: `translate(${handX * UP}px, ${handY * UP}px)` }}>
                <Layer name="hand" style={{ filter: `brightness(${1 + 0.06 * placed})` }} />
              </div>
            </Depth>
          ) : null}
        </div>
      </AbsoluteFill>

      {/* purple heat that builds with the rewards */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 60% 70% at ${project(cam, 170, 560).x}px ${project(cam, 170, 560).y}px, rgba(160,110,255,0.55), rgba(160,110,255,0) 70%)`,
          mixBlendMode: "screen",
          opacity: heat * 0.75 * flicker,
        }}
      />

      {/* warm light of the middle ground */}
      <AbsoluteFill
        style={{
          background: [
            [600, 575, 180],
            [707, 544, 160],
            [640, 840, 260],
            [740, 760, 160],
            [520, 700, 160],
          ]
            .map(([x, y, r]) => {
              const p = project(cam, x, y);
              const rad = r * cam.z * 0.9;
              return `radial-gradient(circle ${rad}px at ${p.x}px ${p.y}px, rgba(255,184,120,0.5), rgba(255,184,120,0) 100%)`;
            })
            .join(", "),
          mixBlendMode: "screen",
          opacity: (illum * 0.55 * breathe + placed * 0.5) * (1 - ramp(f, 16.6 * FPS, 17.2 * FPS)),
        }}
      />

      {/* spotlight that isolates the hand */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse ${520 * (cam.z / 1.53)}px ${560 * (cam.z / 1.53)}px at ${spotX}px ${spotY}px, rgba(22,16,12,0) 30%, rgba(22,16,12,0.72) 100%)`,
          opacity: spot,
        }}
      />

      <Swarm f={f} cam={cam} />
      <Dust f={f} cam={cam} />

      {/* lens vignette */}
      <AbsoluteFill
        style={{
          background: "radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,0) 55%, rgba(18,12,10,0.5) 100%)",
        }}
      />

      <TitleCard f={f} />
      <Grain f={f} />
      <AbsoluteFill style={{ background: "#1C1A17", opacity: fadeIn }} />
      <Audio src={staticFile("score.wav")} />
    </AbsoluteFill>
  );
};
