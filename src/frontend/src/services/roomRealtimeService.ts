import type { HubConnection } from "@microsoft/signalr";

export interface AddVideoToPlaylistType {
  roomId: string;
  videoUrl: string | null;
  mediaId: string | null;
  provider: "YouTube" | "S3" | string;
}

export interface ChangeVideoFromPlaylistItemType {
  roomId: string;
  playlistItemId: string;
}

export const roomRealtimeService = (connection: HubConnection) => ({
  connectToRoom: (roomId: string, previousConnectionId: string | null) =>
    connection.invoke<void>("ConnectToRoom", roomId, previousConnectionId),
  changeVideoFromPlaylist: (request: ChangeVideoFromPlaylistItemType) =>
    connection.invoke<void>("ChangeVideoRoomFromPlaylistItem", request),
  requestTimestampToOwner: (roomId: string) =>
    connection.invoke<void>("RequestCurrentTimestampToOwner", roomId),
  async clockOffset() {
    const start = Date.now();
    const serverTime = await connection.invoke<number>("ServerTime");
    return serverTime - (start + Date.now()) / 2;
  },
});
