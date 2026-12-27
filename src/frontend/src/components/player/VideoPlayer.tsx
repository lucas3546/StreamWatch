import {
  MediaPlayer,
  MediaPlayerInstance,
  MediaProvider,
  type MediaErrorDetail,
} from "@vidstack/react";
import "./player.css";
import { VideoLayout } from "./video-layout";
import type { RoomState } from "../types/RoomState";
import { useEffect, type PointerEvent, type RefObject } from "react";
import { useRoomStore } from "../../stores/roomStore";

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
      onTextTrackChange={() => console.log(player.current?.state.textTrack)}
      className="h-full w-full object-contain"
      onCanPlay={onCanPlay}
    >
      <MediaProvider inert className="w-full h-full object-contain" />
      <VideoLayout />
    </MediaPlayer>
  );
}
