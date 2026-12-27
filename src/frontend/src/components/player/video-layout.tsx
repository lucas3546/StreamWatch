import captionStyles from "./captions.module.css";
import styles from "./video-layout.module.css";
import { useState } from "react";

import { Captions, Controls, useMediaRemote, useMediaState } from "@vidstack/react";

import * as Buttons from "./buttons";
import FloatingChat from "./FloatingChat";
import * as Sliders from "./sliders";
import { TimeGroup } from "./time-group";
import { useRoomStore } from "../../stores/roomStore";
import LiveBadge from "../badge/LiveBadge";

export interface VideoLayoutProps {
  thumbnails?: string;
  hasSubtitles?: boolean;
}

export function VideoLayout({ thumbnails, hasSubtitles }: VideoLayoutProps) {
  const isLeader = useRoomStore((state) => state.isLeader);
  const remote = useMediaRemote();
  const fullscreen = useMediaState("fullscreen");
  const [chatEnabled, setChatEnabled] = useState(true);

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
        className={`${captionStyles.captions}  pointer-events-none media-preview:opacity-0 media-controls:bottom-[85px] opacity-100 absolute inset-0 bottom-4 z-10 select-none break-words  transition-[opacity,bottom] duration-300`}
      />
      {fullscreen && chatEnabled && <FloatingChat />}
      <Controls.Root className={styles.controls}>
        <Controls.Group className={styles.bar}>
          {isLeader ? <Buttons.Play tooltipPlacement="top start" /> : <LiveBadge />}
          <Buttons.Mute tooltipPlacement="top" />
          <Sliders.Volume />
          <TimeGroup />
          {isLeader && <Sliders.Time thumbnails={thumbnails} />}
          {hasSubtitles && <Buttons.Caption tooltipPlacement="top" />}
          <Buttons.Chat
            enabled={chatEnabled}
            onToggle={() => setChatEnabled((enabled) => !enabled)}
          />
          <Buttons.Fullscreen tooltipPlacement="top end" />
        </Controls.Group>
      </Controls.Root>
    </>
  );
}
