import React, { useRef } from "react";
import { createRoot } from "react-dom/client";
import VideoPlayer from "../src/components/player/VideoPlayer";
import { SignalRContext } from "../src/contexts/SignalRContext";
import { useRoomStore } from "../src/stores/roomStore";
const { useVideoSync } = location.search.includes("baseline")
  ? await import("../src/hooks/.youtube-recovery-baseline")
  : await import("../src/hooks/useVideoSync");
import "../src/index.css";

const local = location.search.includes("local");
const room = {
  id: "room", title: "YouTube test", videoProvider: local ? "Local" : "YouTube",
  videoUrl: local ? "/.youtube-recovery-check/video.webm" : "https://www.youtube.com/watch?v=abcdefghijk",
  leaderAccountId: "viewer", isPaused: false, currentVideoTime: 0,
  lastLeaderUpdateTime: 0, playbackVersion: 1, videoRevision: 1,
};
useRoomStore.setState({ room, joined: true, isLeader: true, playerKey: "test:1" });
window.getRoomState = () => useRoomStore.getState();
const connection = {
  on() {}, off() {},
  async invoke(name, state) {
    if (name === "ServerTime") return Date.now();
    if (name === "UpdateVideoState") window.lastPublished = state;
  },
};
function Harness() {
  const player = useRef(null);
  const playback = useVideoSync(player);
  const attach = React.useCallback((instance) => {
    player.current = instance;
    window.player = instance;
  }, []);
  return (
    <div className="aspect-video max-h-[45dvh] w-full md:max-h-full">
      <VideoPlayer roomState={room} player={player} attachPlayer={attach} {...playback} />
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <SignalRContext.Provider value={{ connection }}><Harness /></SignalRContext.Provider>
);
