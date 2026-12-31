import { useParams } from "react-router";
import RoomSidebar, { type RoomSidebarTab } from "../../components/sidebar/Room/RoomSidebar";
import VideoPlayer from "../../components/player/VideoPlayer";
import { useCallback, useEffect, useRef, useState } from "react";
import { roomRealtimeService } from "../../services/roomRealtimeService";
import { useSignalR } from "../../hooks/useSignalR";
import { useMediaState, type MediaPlayerInstance } from "@vidstack/react";
import { useConfirmNavigation } from "../../hooks/useConfirmNavegation";
import { useUser } from "../../contexts/UserContext";
import { useDesktopLayout } from "../../hooks/useDesktopLayout";
import { useVideoSync } from "../../hooks/useVideoSync";
import { useRoomStore } from "../../stores/roomStore";
import RoomBottomBar from "../../components/bottombar/RoomBottomBar";
import { RoomHubUsersHandlers } from "../../signalr/RoomHubUsersHandlers";
import { RoomHubChatHandlers } from "../../signalr/RoomHubMessagesHandlers";
import { RoomHubPlaylistHandlers } from "../../signalr/RoomHubPlaylistHandlers";
import { RoomHubGeneralHandlers } from "../../signalr/RoomHubGeneralHandlers";

export default function RoomPage() {
  const room = useRoomStore((state) => state.room);
  const joined = useRoomStore((state) => state.joined);
  const previousConnectionId = useRef<string | null>(null);
  const { roomId } = useParams<{ roomId: string }>();
  const userId = useUser().user?.nameid;
  const { connection, reloadConnection } = useSignalR();
  const player = useRef<MediaPlayerInstance>(null);
  const [attachedPlayer, setAttachedPlayer] = useState<MediaPlayerInstance | null>(null);
  const attachPlayer = useCallback((instance: MediaPlayerInstance | null) => {
    player.current = instance;
    setAttachedPlayer(instance);
  }, []);
  const muted = useMediaState("muted", { current: attachedPlayer });
  const fullscreen = useMediaState("fullscreen", { current: attachedPlayer });
  const isDesktop = useDesktopLayout();
  const [activeTab, setActiveTab] = useState<RoomSidebarTab>("chat");
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [fullscreenSidebarOpen, setFullscreenSidebarOpen] = useState(false);
  const [floatingChatEnabled, setFloatingChatEnabled] = useState(true);
  const desktopFullscreen = isDesktop && fullscreen && joined && !!attachedPlayer;
  const playback = useVideoSync(player);

  useConfirmNavigation(true, "Are you sure you want to leave the room?", () => {
    void reloadConnection();
    document.title = "StreamWatch · Watch Together"
    previousConnectionId.current = null;
    useRoomStore.getState().reset();
  });

  useEffect(() => {
    if (!connection || !roomId || !userId) return;

    const service = roomRealtimeService(connection);

    const generalHandlers = new RoomHubGeneralHandlers(connection, userId, roomId);
    const userHandlers = new RoomHubUsersHandlers(connection);
    const chatHandlers = new RoomHubChatHandlers(connection, userId);
    const playlistHandlers = new RoomHubPlaylistHandlers(connection);

    let active = true;
    const onRoomClosed = (closedRoomId: string) => {
      if (closedRoomId !== roomId) return;
      useRoomStore.getState().reset();
      window.location.replace("/");
    };
    const leaveBlockedRoom = () => {
      if (!active) return;
      active = false;
      useRoomStore.getState().reset();
      alert("You cannot enter this room because you have been blocked from it.");
      window.location.replace("/");
    };
    const onRoomBlocked = (blockedRoomId: string) => {
      if (blockedRoomId === roomId) leaveBlockedRoom();
    };

    connection.on("RoomClosed", onRoomClosed);
    connection.on("RoomBlocked", onRoomBlocked);
    generalHandlers.registerAll();
    userHandlers.registerAll();
    chatHandlers.registerAll();
    playlistHandlers.registerAll();

    const join = async () => {
      try {
        const clockOffset = await service.clockOffset();
        if (!active) return;
        useRoomStore.setState({ clockOffset });
        const previous = previousConnectionId.current;
        previousConnectionId.current = connection.connectionId;
        await service.connectToRoom(roomId, previous);
      } catch (error) {
        if (String(error).includes("ROOM_BLOCKED")) {
          leaveBlockedRoom();
          return;
        }
        if (!active || connection.state !== "Connected") return;
        console.error("Unable to join room", error);
        alert(String(error).includes("USER_ALREADY_IN_ROOM")
          ? "You are already in this room"
          : "Unable to join the room.");
        window.location.href = "/";
      }
    };
    void join();

    return () => {
      active = false;
      useRoomStore.setState({ joined: false, liveButtonAlive: "sync" });
      connection.off("RoomClosed", onRoomClosed);
      connection.off("RoomBlocked", onRoomBlocked);
      generalHandlers.unregisterAll();
      userHandlers.unregisterAll();
      chatHandlers.unregisterAll();
      playlistHandlers.unregisterAll();
    };
  }, [connection, roomId, userId]);
  const sidebarOpen = desktopFullscreen ? fullscreenSidebarOpen : !isDesktop || desktopSidebarOpen;
  const sidebar = roomId && sidebarOpen ? (
    <RoomSidebar
      videoMuted={joined && !!attachedPlayer && muted}
      onUnmute={() => player.current?.remoteControl.unmute()}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onClose={() => {
        if (desktopFullscreen) setFullscreenSidebarOpen(false);
        else setDesktopSidebarOpen(false);
      }}
    />
  ) : null;

  return (
    <div className="flex h-[calc(100dvh-56px)] w-full flex-col overflow-hidden md:flex-row">
      <div className="flex min-w-0 shrink-0 flex-col md:flex-1 md:bg-navigation">
        <div className="flex min-h-0 justify-center overflow-hidden bg-basecolor md:flex-1 md:rounded-2xl">
          <div className="aspect-video max-h-[45dvh] w-full min-w-0 md:max-h-full">
            {!joined && <p role="status" className="text-center text-yellow-400">Syncing…</p>}
            {room && joined && (
              <VideoPlayer
                roomState={room}
                player={player}
                attachPlayer={attachPlayer}
                {...playback}
                isDesktop={isDesktop}
                chatEnabled={isDesktop ? fullscreenSidebarOpen : floatingChatEnabled}
                onToggleChat={() => {
                  if (isDesktop) setFullscreenSidebarOpen((open) => !open);
                  else setFloatingChatEnabled((enabled) => !enabled);
                }}
                fullscreenSidebar={desktopFullscreen ? sidebar : null}
              />
            )}
          </div>
        </div>
        <div className="w-full shrink-0 md:h-12">
          <RoomBottomBar />
        </div>
      </div>

      {!desktopFullscreen && sidebar}
      {roomId && isDesktop && !desktopFullscreen && !desktopSidebarOpen && (
        <button
          type="button"
          onClick={() => setDesktopSidebarOpen(true)}
          className="fixed top-15 right-4 z-50 cursor-pointer rounded-md bg-navigation px-2 py-1 shadow-lg hover:bg-navigation-hover"
        >
          Open Chat
        </button>
      )}
    </div>
  );
}
