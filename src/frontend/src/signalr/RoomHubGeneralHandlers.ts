import type { HubConnection } from "@microsoft/signalr";
import { useRoomStore } from "../stores/roomStore";
import type { RoomUpdatedModel } from "../components/types/RoomUpdatedModel";
import type { BasicUserRoomModel } from "../components/types/BasicUserRoomModel";
import type { PlaybackState, RoomState } from "../components/types/RoomState";

export class RoomHubGeneralHandlers {
  private connection: HubConnection;
  private userId: string;
  private roomId: string;

  constructor(connection: HubConnection, userId: string, roomId: string) {
    this.connection = connection;
    this.userId = userId;
    this.roomId = roomId;
  }

  private onJoined = (room: RoomState, users: BasicUserRoomModel[]) => {
    if (room.id !== this.roomId) return;
    document.title = "Room: " + room.title;
    useRoomStore.setState({
      room,
      joined: true,
      roomUsers: users,
      playlistItems: room.playlistVideoItems ?? [],
      isLeader: room.leaderAccountId === this.userId,
      liveButtonAlive: "sync",
      playerKey: this.connection.connectionId + ":" + room.videoRevision,
    });
  };

  private onVotes = (update: Pick<RoomState, "id" | "votingRound" | "votes">) => {
    const { room, joined } = useRoomStore.getState();
    if (!joined || !room || room.id !== update.id || room.votingRound !== update.votingRound) return;
    useRoomStore.setState({ room: { ...room, votes: update.votes } });
  };

  private onRoomUpdated = (model: RoomUpdatedModel) => {
    const { room } = useRoomStore.getState();
    if (!room || room.id !== this.roomId) return;
    document.title = "Room: " + (model.title ?? room.title);
    useRoomStore.setState({
      room: {
        ...room,
        title: model.title ?? room.title,
        isTitleAutomatic: model.isTitleAutomatic ?? room.isTitleAutomatic,
        category: model.category ?? room.category,
        communityVoting: model.communityVoting ?? room.communityVoting,
        votingRound: model.votingRound ?? room.votingRound,
        votes: model.votingRound > room.votingRound ? [] : room.votes,
        isPublic: model.isPublic ?? room.isPublic,
      },
    });
  };

  private onPlayback = (update: PlaybackState) => {
    const { room, joined } = useRoomStore.getState();
    if (!joined || !room || room.id !== update.id || update.playbackVersion <= room.playbackVersion) return;

    const changedVideo = update.videoRevision !== room.videoRevision;
    if (update.title !== undefined) document.title = "Room: " + update.title;
    useRoomStore.setState({
      room: { ...room, ...update, ...(changedVideo && { subtitle: update.subtitle ?? null }) },
      isLeader: update.leaderAccountId === this.userId,
      ...(changedVideo && {
        playerKey: this.connection.connectionId + ":" + update.videoRevision,
        liveButtonAlive: "sync",
      }),
    });
  };

  public registerAll() {
    this.connection.on("PlaylistVotesUpdated", this.onVotes);
    this.connection.on("RoomJoined", this.onJoined);
    this.connection.on("RoomUpdated", this.onRoomUpdated);
    this.connection.on("RoomVideoStateUpdated", this.onPlayback);
  }

  public unregisterAll() {
    this.connection.off("PlaylistVotesUpdated", this.onVotes);
    this.connection.off("RoomJoined", this.onJoined);
    this.connection.off("RoomUpdated", this.onRoomUpdated);
    this.connection.off("RoomVideoStateUpdated", this.onPlayback);
  }
}
