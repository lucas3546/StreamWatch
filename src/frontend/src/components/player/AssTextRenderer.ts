import JASSUB from "jassub";
import workerUrl from "jassub/dist/worker/worker.js?worker&url";
import wasmUrl from "jassub/dist/wasm/jassub-worker.wasm?url";
import modernWasmUrl from "jassub/dist/wasm/jassub-worker-modern.wasm?url";
import wasmWorkerUrl from "jassub/dist/wasm/jassub-worker.js?url";
import modernWasmWorkerUrl from "jassub/dist/wasm/jassub-worker-modern.js?url";
import fallbackFont from "jassub/dist/default.woff2?url";

export function createRenderer(video: HTMLVideoElement, subContent: string) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;pointer-events:none";
  video.after(canvas);
  try {
    return new JASSUB({
      video, canvas, subContent, workerUrl, wasmUrl, modernWasmUrl, wasmWorkerUrl,
      modernWasmWorkerUrl, queryFonts: false, fonts: [fallbackFont], maxRenderHeight: 1080,
    });
  } catch (error) {
    canvas.remove();
    throw error;
  }
}
