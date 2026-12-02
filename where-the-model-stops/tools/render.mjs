// Final render: node tools/render.mjs  ->  out/where-the-model-stops.mp4 (1920x1080, 30 fps, h264 + aac)
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import path from "node:path";

const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Film" });
let last = -1;
await renderMedia({
  serveUrl,
  composition,
  codec: "h264",
  crf: 16,
  audioCodec: "aac",
  audioBitrate: "320k",
  outputLocation: path.resolve("out/where-the-model-stops.mp4"),
  onProgress: ({ progress }) => {
    const p = Math.floor(progress * 10);
    if (p !== last) { last = p; process.stdout.write(p * 10 + "% "); }
  },
});
console.log("done");
