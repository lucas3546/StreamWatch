import { create } from "zustand";
import type { BasicUserRoomModel } from "../components/types/BasicUserRoomModel";
import type { PlaylistVideoItemModel } from "../components/types/PlaylistVideoItemModel";
import type { RoomState } from "../components/types/RoomState";
import type { LiveStatusType } from "../components/types/LiveStatusType";
import type { RoomChatMessageType } from "../components/types/RoomMessageType";

interface RoomStore {
  clockOffset: number;
  joined: boolean;
  playerKey: string;
  room: RoomState | null;
  playlistItems: PlaylistVideoItemModel[];
  chatMessages: RoomChatMessageType[];
  roomUsers: BasicUserRoomModel[];
  isLeader: boolean;
  liveButtonAlive: LiveStatusType;

  addPlaylistItem: (item: PlaylistVideoItemModel) => void;
  addChatMessage: (msg: RoomChatMessageType) => void;
  addUserRoom: (user: BasicUserRoomModel) => void;
  removeUserRoom: (userId: string) => void;
  setLiveButton: (type: LiveStatusType) => void;
  setPlayerKey: (key: string) => void;
  reset: () => void;
}

const initialState = {
  clockOffset: 0,
  joined: false,
  playerKey: "",
  room: null,
  playlistItems: [],
  chatMessages: [],
  roomUsers: [],
  isLeader: false,
  liveButtonAlive: "sync" as LiveStatusType,
};

export const useRoomStore = create<RoomStore>((set) => ({
  ...initialState,

  addPlaylistItem: (item) =>
    set((state) => ({
      playlistItems: state.playlistItems.some((entry) => entry.id === item.id)
        ? state.playlistItems
        : [...state.playlistItems, item],
    })),

  addChatMessage: (msg) =>
    set((state) => ({
      chatMessages: [...state.chatMessages, msg],
    })),

  addUserRoom: (user) =>
    set((state) => ({
      roomUsers: state.roomUsers.some((entry) => entry.userId === user.userId)
        ? state.roomUsers.map((entry) => entry.userId === user.userId ? user : entry)
        : [...state.roomUsers, user],
    })),

  removeUserRoom: (userId: string) =>
    set((state) => ({
      roomUsers: state.roomUsers.filter((u) => u.userId !== userId),
    })),

  setLiveButton: (livebutton) => set({ liveButtonAlive: livebutton }),

  setPlayerKey: (key) => set({ playerKey: key }),

  reset: () => set(initialState),
}));
