import { useEffect } from "react";
import type { MediaPlayerInstance, TextRenderer, TextTrack } from "@vidstack/react";
import type JASSUB from "jassub";

// Vidstack 1.12's LibASSTextRenderer calls the old JASSUB 1.x API.
// Keep Vidstack in charge of selection and use its renderer lifecycle with JASSUB 2.
export function useAssRenderer(player: MediaPlayerInstance | null, content?: string) {
  useEffect(() => {
    if (!player || !content || !window.Worker || !window.OffscreenCanvas ||
        !HTMLCanvasElement.prototype.transferControlToOffscreen) return;

    let video: HTMLVideoElement | null = null;
    let current: TextTrack | null = null;
    let instance: JASSUB | undefined;
    let generation = 0;
    let timeout: number | undefined;
    let registered = true;

    function stop() {
      generation++;
      current = null;
      window.clearTimeout(timeout);
      const old = instance;
      instance = undefined;
      if (old) {
        void old.destroy().catch(() => old._worker.terminate());
        // A failed worker may never resolve the ready promise awaited by destroy().
        old._worker.terminate();
      }
    }

    function fallback(token: number) {
      if (!registered || token !== generation) return;
      registered = false;
      player?.textRenderers.remove(renderer);
    }

    async function start(target: HTMLVideoElement, source: string, token: number) {
      timeout = window.setTimeout(() => fallback(token), 15000);
      try {
        const { createRenderer } = await import("../components/player/AssTextRenderer");
        if (generation !== token) return;
        const active = instance = createRenderer(target, source);
        active._worker.addEventListener("error", () => fallback(token));
        await active.ready;
        if (generation === token) window.clearTimeout(timeout);
      } catch {
        fallback(token);
      }
    }

    const renderer: TextRenderer = {
      priority: 0,
      canRender: (track, element) => !!element && (track.type === "ass" || track.type === "ssa"),
      attach(element) { video = element; },
      detach() { stop(); video = null; },
      changeTrack(track) {
        if (current === track) return;
        stop();
        current = track;
        if (track && video) void start(video, content, generation);
      },
    };
    player.textRenderers.add(renderer);
    return () => {
      if (registered) player.textRenderers.remove(renderer);
      registered = false;
    };
  }, [player, content]);
}
