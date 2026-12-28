import { useMemo, useState } from "react";
import PlaylistVideoItem from "./PlaylistVideoItem";
import Icon from "../../icon/Icon";
import { MdOutlinePlaylistPlay } from "react-icons/md";
import AddToPlaylist from "./AddToPlaylistModal";
import { useSignalR } from "../../../hooks/useSignalR";
import { roomRealtimeService } from "../../../services/roomRealtimeService";
import { useUser } from "../../../contexts/UserContext";
import type { BasicUserRoomModel } from "../../types/BasicUserRoomModel";
import { useRoomStore } from "../../../stores/roomStore";
import BaseModal from "../BaseModal";

export default function PlaylistModal() {
  const { connection } = useSignalR();
  const room = useRoomStore((state) => state.room);
  const playlistItems = useRoomStore((state) => state.playlistItems);
  const isLeader = useRoomStore((state) => state.isLeader);
  const joined = useRoomStore((state) => state.joined);
  const users = useRoomStore((state) => state.roomUsers);
  const { user } = useUser();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const myVote = room?.votes?.find(vote => vote.userId === user?.nameid)?.playlistItemId;
  const voters = useMemo(() => {
    const members = new Map(users.map(member => [member.userId, member]));
    const grouped = new Map<string, BasicUserRoomModel[]>();
    for (const vote of room?.votes ?? []) {
      const member = members.get(vote.userId);
      if (!member) continue;
      const list = grouped.get(vote.playlistItemId) ?? [];
      list.push(member);
      grouped.set(vote.playlistItemId, list);
    }
    return grouped;
  }, [users, room?.votes]);
  const [isOpen, setIsOpen] = useState(false);
  const newestFirst = useMemo(() => {
    // Use reverse insertion order when timestamps are equal or unavailable.
    return [...playlistItems].reverse().sort((first, second) => {
      const firstAdded = Date.parse(first.createdAt) || 0;
      const secondAdded = Date.parse(second.createdAt) || 0;
      return secondAdded - firstAdded;
    });
  }, [playlistItems]);

  const onClickVideoItem = async (itemId: string) => {
    if (!connection || !joined || !room || pending) return;
    const service = roomRealtimeService(connection);
    setPending(true);
    setError("");
    try {
      if (isLeader) {
        await service.changeVideoFromPlaylist({
          roomId: room.id,
          playlistItemId: itemId,
          videoRevision: room.videoRevision,
        });
      } else {
        await service.setVote(room.id, room.votingRound, myVote === itemId ? null : itemId);
      }
    } catch {
      setError("The playlist could not be updated. Please try again.");
    } finally {
      setPending(false);
    }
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
        <p className="text-sm text-neutral-300">
          {!room?.communityVoting ? "Leader only" : isLeader
            ? "Community voting · Play a video to clear votes."
            : "Community voting · Select a video to vote. Select again to undo."}
        </p>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

        <div className="overflow-y-auto max-h-64 flex flex-col gap-2 rounded-md p-1">
          {newestFirst.map((item) => (
            <PlaylistVideoItem
              key={item.id}
              item={item}
              voters={voters.get(item.id) ?? []}
              selected={myVote === item.id}
              disabled={pending || !joined || (!isLeader && !room?.communityVoting)}
              onClick={onClickVideoItem}
              active={room?.playlistItemId ? room.playlistItemId === item.id : room?.videoUrl === item.videoUrl}
            />
          ))}
        </div>
      </div>
    </BaseModal>
  );
}
