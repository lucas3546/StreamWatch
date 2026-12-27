import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { validateSubtitle } = await vite.ssrLoadModule("/src/utils/subtitleFile.ts");

test("accepts SRT, VTT, ASS and SSA case-insensitively up to 5 MiB", () => {
  for (const name of ["movie.SrT", "movie.VTT", "episode.ass", "subs.Ssa"]) {
    assert.equal(validateSubtitle({ name, size: 5 * 1024 * 1024 }), null);
  }
});

test("rejects oversized, empty and unsupported files", () => {
  assert.ok(validateSubtitle({ name: "a.vtt", size: 0 }));
  assert.ok(validateSubtitle({ name: "a.ass", size: 5242881 }));
  assert.ok(validateSubtitle({ name: "a.ssa.exe", size: 10 }));
});

test("Vidstack's SRT parser preserves milliseconds, emphasis and multiline UTF-8", async () => {
  const { parseText } = await import("media-captions");
  const source = "\uFEFF1\r\n00:00:01,125 --> 00:00:03,456\r\n<i>Olá</i>\r\n<b>Hi</b>\r\n\r\n2\r\n00:00:04,001 --> 00:00:05,999\r\nEnd";
  const { cues } = await parseText(source, { type: "srt" });
  assert.deepEqual(cues.map(cue => [cue.startTime, cue.endTime, cue.text]), [
    [1.125, 3.456, "<i>Olá</i>\n<b>Hi</b>"],
    [4.001, 5.999, "End"],
  ]);
});
