import type { HubConnection } from "@microsoft/signalr";
import { useRoomStore } from "../stores/roomStore";
import type { PlaylistVideoItemModel } from "../components/types/PlaylistVideoItemModel";

export class RoomHubPlaylistHandlers {
  private connection: HubConnection;
  private store = useRoomStore.getState();
  constructor(connection: HubConnection) {
    this.connection = connection;
  }

  private onReceiveNewVideoToPlaylist = (
    playlistItem: PlaylistVideoItemModel,
  ) => {
    console.log("Received new playlist item:", playlistItem);
    this.store.addPlaylistItem(playlistItem);
  };

  public registerAll() {
    this.connection.on("NewPlaylistVideo", this.onReceiveNewVideoToPlaylist);
  }

  public unregisterAll() {
    this.connection.off("NewPlaylistVideo", this.onReceiveNewVideoToPlaylist);
  }
}
