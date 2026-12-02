// Render chosen frames as JPEG stills for review: node tools/stills.mjs outDir 30 100 ...
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";
import fs from "node:fs";

const [outDir, ...frames] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Film" });
for (const f of frames) {
  await renderStill({
    serveUrl,
    composition,
    frame: Number(f),
    output: path.join(outDir, `f${String(f).padStart(3, "0")}.jpeg`),
    imageFormat: "jpeg",
    jpegQuality: 85,
    scale: Number(process.env.SCALE ?? 0.5),
  });
  process.stdout.write(f + " ");
}
