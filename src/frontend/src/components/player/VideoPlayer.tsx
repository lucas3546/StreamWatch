import { Portal } from "@headlessui/react";
import {
  MediaPlayer,
  MediaPlayerInstance,
  MediaProvider,
  TextTrack,
  useMediaPlayer,
  type MediaErrorDetail,
} from "@vidstack/react";
import "./player.css";
import { VideoLayout, type FullscreenChatProps } from "./video-layout";
import type { RoomState } from "../types/RoomState";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode, type RefCallback, type RefObject } from "react";
import { useRoomStore } from "../../stores/roomStore";

import type { SubtitleTrack } from "../types/SubtitleTrack";
import { FullscreenModalContext } from "../modals/FullscreenModalContext";
import { useAssRenderer } from "../../hooks/useAssRenderer";

function SubtitleLayout({ subtitle, ...chat }: FullscreenChatProps & { subtitle: SubtitleTrack }) {
  const player = useMediaPlayer();
  const [content, setContent] = useState<string>();
  const [failed, setFailed] = useState(false);
  const needsLibass = subtitle.format === "ass" || subtitle.format === "ssa";
  useAssRenderer(player, needsLibass && !failed ? content : undefined);

  useEffect(() => {
    if (!player) return;
    const { textTracks } = player;
    const controller = new AbortController();
    let track: TextTrack | undefined;
    const fail = () => {
      if (!controller.signal.aborted) setFailed(true);
    };

    async function load() {
      // Both renderers consume the same response, including after toggling captions.
      const response = await fetch(subtitle.url, { signal: controller.signal, credentials: "omit" });
      if (!response.ok) return fail();
      const text = await response.text();
      if (!text.trim() || controller.signal.aborted) return fail();
      const loadedTrack = new TextTrack({
        content: text, type: subtitle.format, kind: "subtitles",
        label: subtitle.label || subtitle.language || "Subtitles", language: subtitle.language || "und",
      });
      loadedTrack.addEventListener("error", fail, { once: true, signal: controller.signal });
      loadedTrack.addEventListener("load", () => {
        if (!loadedTrack.cues.length) return fail();
        // Activate once after parsing so a manual toggle applies to this video only.
        track = loadedTrack;
        textTracks.add(loadedTrack);
        loadedTrack.setMode("showing");
        setContent(text);
      }, { once: true, signal: controller.signal });
    }
    void load().catch(fail);
    return () => {
      controller.abort();
      if (track) textTracks.remove(track);
    };
  }, [player, subtitle.url, subtitle.format, subtitle.label, subtitle.language]);

  return <>
    <VideoLayout {...chat} hasSubtitles={!!content && !failed} subtitleFormat={subtitle.format} />
    {failed && <p role="status" className="pointer-events-none absolute top-2 left-2 rounded bg-black/75 p-1 text-sm text-white">
      Subtitles unavailable
    </p>}
  </>;
}

interface VideoPlayerProps extends FullscreenChatProps {
  fullscreenSidebar: ReactNode;
  roomState: RoomState;
  player: RefObject<MediaPlayerInstance | null>;
  attachPlayer: RefCallback<MediaPlayerInstance>;
  onSeeked: (position: number) => void;
  onWaiting: () => void;
  onPlay: () => void;
  onPlaying: () => void;
  onPause: () => void;
  onError: (nativeEvent: MediaErrorDetail) => void;
  onEnded: () => void;
  onCanPlay: () => void;
  onRetryPlayback?: () => void;
}

export default function VideoPlayer({
  roomState,
  player,
  attachPlayer,
  onSeeked,
  onWaiting,
  onPlay,
  onPlaying,
  onPause,
  onError,
  onEnded,
  onCanPlay,
  onRetryPlayback,
  fullscreenSidebar,
  ...chat
}: VideoPlayerProps) {
  const playerKey = useRoomStore((state) => state.playerKey);
  const fullscreenSidebarRef = useRef<HTMLElement>(null);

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
      ref={attachPlayer}
      onSeeked={onSeeked}
      onWaiting={onWaiting}
      onPlay={onPlay}
      onPlaying={onPlaying}
      onPause={onPause}
      onError={onError}
      onEnded={onEnded}
      className="h-full w-full bg-black object-contain"
      onCanPlay={onCanPlay}
    >
      <div
        className="relative h-full min-w-0 flex-1 overflow-hidden bg-black"
        onPointerMove={showControlsOnMouseMove}
        onMouseLeave={hideControls}
      >
        <MediaProvider inert className="room-media-provider" />
        {roomState.videoProvider === "Local" && roomState.subtitle
          ? <SubtitleLayout key={roomState.subtitle.url} subtitle={roomState.subtitle} {...chat} />
          : <VideoLayout {...chat} />}
        {onRetryPlayback && (
          <button
            type="button"
            className="primary-action absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
            onClick={onRetryPlayback}
          >
            Retry playback
          </button>
        )}
      </div>
      {fullscreenSidebar && (
        <aside
          ref={fullscreenSidebarRef}
          aria-label="Room sidebar"
          className="m-3 flex shrink-0 cursor-auto self-stretch select-text [&>.room-sidebar]:rounded-2xl"
        >
          <FullscreenModalContext.Provider value={true}>
            {/* Keep sidebar menus inside the fullscreen player and outside the scrolling list. */}
            <Portal.Group target={fullscreenSidebarRef}>
              {fullscreenSidebar}
            </Portal.Group>
          </FullscreenModalContext.Provider>
        </aside>
      )}
    </MediaPlayer>
  );
}
