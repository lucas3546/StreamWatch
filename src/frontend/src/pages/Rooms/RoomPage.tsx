import { useParams } from "react-router";
import RoomSidebar from "../../components/sidebar/Room/RoomSidebar";
import VideoPlayer from "../../components/player/VideoPlayer";
import { useEffect, useRef } from "react";
import { roomRealtimeService } from "../../services/roomRealtimeService";
import { useSignalR } from "../../hooks/useSignalR";
import type { MediaPlayerInstance } from "@vidstack/react";
import { useConfirmNavigation } from "../../hooks/useConfirmNavegation";
import { useUser } from "../../contexts/UserContext";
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
  const isLeader = useRoomStore((state) => state.isLeader);
  const { roomId } = useParams<{ roomId: string }>();
  const userId = useUser().user?.nameid;
  const { connection, reloadConnection } = useSignalR();
  const player = useRef<MediaPlayerInstance>(null);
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

    generalHandlers.registerAll();
    userHandlers.registerAll();
    chatHandlers.registerAll();
    playlistHandlers.registerAll();

    let active = true;
    const join = async () => {
      try {
        const clockOffset = await service.clockOffset();
        if (!active) return;
        useRoomStore.setState({ clockOffset });
        const previous = previousConnectionId.current;
        previousConnectionId.current = connection.connectionId;
        await service.connectToRoom(roomId, previous);
      } catch (error) {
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
      generalHandlers.unregisterAll();
      userHandlers.unregisterAll();
      chatHandlers.unregisterAll();
      playlistHandlers.unregisterAll();
    };
  }, [connection, roomId, userId]);
  return (
    <>
      <div className="flex flex-col sm:flex-row w-full h-[calc(100vh-56px)] overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col md:bg-navigation">
          <div className="flex-1 min-h-0 overflow-hidden flex justify-center bg-basecolor md:rounded-2xl">
            <div className="aspect-video w-full max-h-full min-w-0">
              {!joined && <p role="status" className="text-center text-yellow-400">Syncing…</p>}
              {room && joined && (
                <VideoPlayer
                  roomState={room}
                  player={player}
                  {...playback}
                />
              )}
              

            </div>
            
          </div>
          {/*isLeader && (
            <p className="hidden md:block text-xs text-yellow-500 text-center select-none">
              ★ You are the leader of this room ★
            </p>
          )*/}
          <div className="w-full shrink-0 md:h-12">
            <RoomBottomBar />
          </div>
        </div>

        {roomId && <RoomSidebar />}
      </div>
    </>
  );
}
