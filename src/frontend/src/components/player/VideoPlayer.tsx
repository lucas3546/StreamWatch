import {
  MediaPlayer,
  MediaPlayerInstance,
  MediaProvider,
  TextTrack,
  type MediaTextTrackChangeRequestEvent,
  useMediaPlayer,
  type MediaErrorDetail,
} from "@vidstack/react";
import "./player.css";
import { VideoLayout } from "./video-layout";
import type { RoomState } from "../types/RoomState";
import { useEffect, useState, type PointerEvent, type RefObject } from "react";
import { useRoomStore } from "../../stores/roomStore";

import type { SubtitleTrack } from "../types/SubtitleTrack";
import { useAssRenderer } from "../../hooks/useAssRenderer";

function SubtitleLayout({ subtitle }: { subtitle: SubtitleTrack }) {
  const player = useMediaPlayer();
  const [content, setContent] = useState<string>();
  const [failed, setFailed] = useState(false);
  const needsLibass = subtitle.format === "ass" || subtitle.format === "ssa";
  useAssRenderer(player, needsLibass && !failed ? content : undefined);

  useEffect(() => {
    if (!player) return;
    const controller = new AbortController();
    let track: TextTrack | undefined;
    // Only explicit viewer requests should affect future videos, never teardown or load errors.
    player.el?.addEventListener("media-text-track-change-request", event => {
      const { mode } = (event as MediaTextTrackChangeRequestEvent).detail;
      try { localStorage.setItem("subtitles", mode === "showing" ? "on" : "off"); } catch { /* Storage is optional. */ }
    }, { capture: true, signal: controller.signal });
    function fail() {
      if (!controller.signal.aborted) {
        track?.setMode("disabled");
        setFailed(true);
      }
    }

    async function load() {
      // Both renderers consume the same response, including after toggling captions.
      const response = await fetch(subtitle.url, { signal: controller.signal, credentials: "omit" });
      if (!response.ok) return fail();
      const text = await response.text();
      if (!text.trim() || controller.signal.aborted) return fail();
      let enabled = true;
      try { enabled = localStorage.getItem("subtitles") !== "off"; } catch { /* Storage is optional. */ }
      track = new TextTrack({
        content: text, type: subtitle.format, kind: "subtitles",
        label: subtitle.label || subtitle.language || "Subtitles", language: subtitle.language || "und",
        default: enabled,
      });
      track.addEventListener("error", fail, { signal: controller.signal });
      track.addEventListener("load", () => {
        if (!track?.cues.length) return fail();
        setContent(text);
      }, { signal: controller.signal });
      player?.textTracks.add(track);
    }
    void load().catch(fail);
    return () => {
      controller.abort();
      if (track) player.textTracks.remove(track);
    };
  }, [player, subtitle.url, subtitle.format, subtitle.label, subtitle.language]);

  return <>
    <VideoLayout hasSubtitles={!!content && !failed} />
    {failed && <p role="status" className="pointer-events-none absolute top-2 left-2 rounded bg-black/75 p-1 text-sm text-white">
      Subtitles unavailable
    </p>}
  </>;
}

interface VideoPlayerProps {
  roomState: RoomState;
  player: RefObject<MediaPlayerInstance | null>;
  onSeeked: (position: number) => void;
  onWaiting: () => void;
  onPlay: () => void;
  onPause: () => void;
  onError: (nativeEvent: MediaErrorDetail) => void;
  onEnded: () => void;
  onCanPlay: () => void;
}

export default function VideoPlayer({
  roomState,
  player,
  onSeeked,
  onWaiting,
  onPlay,
  onPause,
  onError,
  onEnded,
  onCanPlay,
}: VideoPlayerProps) {
  const playerKey = useRoomStore((state) => state.playerKey);
  useEffect(() => {
    const mediaElement = player.current?.el; 

    if (!mediaElement) return;

    const videoOrIframe = mediaElement.querySelector(
      "video, iframe",
    ) as HTMLElement | null;
    if (videoOrIframe) {
      // Aplica estilos directamente
      Object.assign(videoOrIframe.style, {
        maxWidth: "100%",
        maxHeight: "100%",
        width: "100%",
        height: "120%",
        objectFit: "contain",
        margin: "0 auto",
        display: "block",
        padding: "5px",
        backgroundColor: "black",
      });
    }
  }, [player, playerKey, roomState.videoUrl]);

  const showControlsOnMouseMove = (event: PointerEvent) => {
    const media = player.current;
    if (event.pointerType !== "mouse" || !media) return;

    // Vidstack's idle tracking skips mouse movement while paused.
    media.controls.show(0, event.nativeEvent);
    if (!media.state.paused) media.controls.hide(undefined, event.nativeEvent);
  };

  const hideControls = () => {
    player.current?.controls.hide();
  };

  return (
    <MediaPlayer
      muted
      playsInline
      controls={false}
      keyDisabled
      key={playerKey}
      src={roomState.videoUrl}
      ref={player}
      onSeeked={onSeeked}
      onWaiting={onWaiting}
      onPlay={onPlay}
      onPause={onPause}
      onError={onError}
      onEnded={onEnded}
      onPointerMove={showControlsOnMouseMove}
      onMouseLeave={hideControls}
      className="h-full w-full object-contain"
      onCanPlay={onCanPlay}
    >
      <MediaProvider inert className="w-full h-full object-contain" />
      {roomState.videoProvider === "Local" && roomState.subtitle
        ? <SubtitleLayout key={roomState.subtitle.url} subtitle={roomState.subtitle} />
        : <VideoLayout />}
    </MediaPlayer>
  );
}
