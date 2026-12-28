import { useMemo, useState } from "react";
import PlaylistVideoItem from "./PlaylistVideoItem";
import Icon from "../../icon/Icon";
import { MdOutlinePlaylistPlay } from "react-icons/md";
import AddToPlaylist from "./AddToPlaylistModal";
import { useSignalR } from "../../../hooks/useSignalR";
import {
  roomRealtimeService,
  type ChangeVideoFromPlaylistItemType,
} from "../../../services/roomRealtimeService";
import { useRoomStore } from "../../../stores/roomStore";
import BaseModal from "../BaseModal";

export default function PlaylistModal() {
  const { connection } = useSignalR();
  const room = useRoomStore((state) => state.room);
  const playlistItems = useRoomStore((state) => state.playlistItems);
  const isLeader = useRoomStore((state) => state.isLeader); 
  const [isOpen, setIsOpen] = useState(false);
  const newestFirst = useMemo(() => {
    // Use reverse insertion order when timestamps are equal or unavailable.
    return [...playlistItems].reverse().sort((first, second) => {
      const firstAdded = Date.parse(first.createdAt) || 0;
      const secondAdded = Date.parse(second.createdAt) || 0;
      return secondAdded - firstAdded;
    });
  }, [playlistItems]);

  const onClickVideoItem = (itemId: string) => {
    if (!connection) return;

    if (!isLeader) return alert("You're not the leader of this room")

    const service = roomRealtimeService(connection);

    console.log(itemId);
    const request: ChangeVideoFromPlaylistItemType = {
      roomId: room?.id ?? "",
      playlistItemId: itemId,
    };

    void service.changeVideoFromPlaylist(request).catch((error) => console.error("Video change failed", error));
  };

  const openButtonContent = (
    <>
      <Icon icon={MdOutlinePlaylistPlay} />
      <span className="ml-1">Playlist</span>
    </>
  );

  return (
    <BaseModal
      title="Playlist"
      isOpen={isOpen}
      setIsOpen={setIsOpen}
      openButtonClassname="bg-neutral-700 text-sm py-1 px-3 rounded-2xl flex items-center ml-2 cursor-pointer hover:bg-neutral-600 transition-colors"
      openButtonContent={openButtonContent}
      blurBackground={true}
    >
      <div
        className="bg-neutral-800/60 backdrop-blur-sm
                          rounded-xl p-4 shadow-lg space-y-4"
      >
        <AddToPlaylist />

        <div className="overflow-y-auto max-h-64 flex flex-col gap-2 rounded-md p-1">
          {newestFirst.map((item) => (
            <PlaylistVideoItem
              key={item.id}
              item={item}
              onClick={onClickVideoItem}
              active={room?.playlistItemId ? room.playlistItemId === item.id : room?.videoUrl === item.videoUrl}
            />
          ))}
        </div>
      </div>
    </BaseModal>
  );
}
