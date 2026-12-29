import captionStyles from "./captions.module.css";
import styles from "./video-layout.module.css";

import { Captions, Controls, useMediaRemote, useMediaState } from "@vidstack/react";

import * as Buttons from "./buttons";
import FloatingChat from "./FloatingChat";
import * as Sliders from "./sliders";
import { TimeGroup } from "./time-group";
import { useRoomStore } from "../../stores/roomStore";
import LiveBadge from "../badge/LiveBadge";
import MutedVideoBadge from "../badge/MutedVideoBadge";
import type { SubtitleTrack } from "../types/SubtitleTrack";

export interface FullscreenChatProps {
  isDesktop: boolean;
  chatEnabled: boolean;
  onToggleChat: () => void;
}

interface VideoLayoutProps extends FullscreenChatProps {
  thumbnails?: string;
  hasSubtitles?: boolean;
  subtitleFormat?: SubtitleTrack["format"];
}

export function VideoLayout({
  thumbnails, hasSubtitles, subtitleFormat, isDesktop, chatEnabled, onToggleChat,
}: VideoLayoutProps) {
  const isLeader = useRoomStore((state) => state.isLeader);
  const remote = useMediaRemote();
  const fullscreen = useMediaState("fullscreen");
  const muted = useMediaState("muted");

  return (
    <>
      {/* Keep video-area input above the provider and below the controls. */}
      <div
        className="absolute inset-0 z-0"
        onClick={isLeader ? (event) => {
          if (useRoomStore.getState().isLeader) remote.togglePaused(event.nativeEvent);
        } : undefined}
      />
      <Captions
        data-subtitle-format={subtitleFormat}
        className={`${captionStyles.captions}  pointer-events-none media-preview:opacity-0 media-controls:bottom-[85px] opacity-100 absolute inset-0 bottom-4 z-10 select-none break-words  transition-[opacity,bottom] duration-300`}
      />
      {fullscreen && !isDesktop && chatEnabled && <FloatingChat />}
      <Controls.Root className={styles.controls}>
        {muted && (
          <div className={`${styles.mutedNotice} hidden md:flex`}>
            <MutedVideoBadge onUnmute={() => remote.unmute()} />
          </div>
        )}
        <Controls.Group className={styles.bar}>
          {isLeader ? <Buttons.Play tooltipPlacement="top start" /> : <LiveBadge />}
          <Buttons.Mute tooltipPlacement="top" />
          <Sliders.Volume />
          <TimeGroup />
          {isLeader && <Sliders.Time thumbnails={thumbnails} />}
          <div className={styles.trailingControls}>
            {hasSubtitles && <Buttons.Caption tooltipPlacement="top" />}
            <Buttons.Chat
              enabled={chatEnabled}
              label={isDesktop ? "Room sidebar in fullscreen" : "Floating chat in fullscreen"}
              onToggle={onToggleChat}
            />
            <Buttons.Fullscreen tooltipPlacement="top end" />
          </div>
        </Controls.Group>
      </Controls.Root>
    </>
  );
}
