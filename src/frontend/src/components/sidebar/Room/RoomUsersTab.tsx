import { useEffect, useState } from "react";
import { useUser } from "../../../contexts/UserContext";
import { useSignalR } from "../../../hooks/useSignalR";
import { roomRealtimeService } from "../../../services/roomRealtimeService";
import BlockedRoomUsersModal from "../../modals/BlockedRoomUsersModal";
import { getFriends } from "../../../services/friendshipService";
import { useRoomStore } from "../../../stores/roomStore";
import type { UpdateFriendshipStatusModel } from "../../types/UpdatedFriendshipStatusModel";
import RoomUserTabItem, { type RoomFriendshipStatus } from "./RoomUserTabItem";

function updateStatus(
  statuses: Map<string, RoomFriendshipStatus>,
  userId: string,
  status: RoomFriendshipStatus,
) {
  if (status === "none") statuses.delete(userId);
  else statuses.set(userId, status);
}

export default function RoomUsersTab() {
  const roomUsers = useRoomStore((state) => state.roomUsers);
  const room = useRoomStore((state) => state.room);
  const accountId = useUser().user?.nameid;
  const { connection } = useSignalR();
  const [lookup, setLookup] = useState<{
    accountId: string;
    statuses: Map<string, RoomFriendshipStatus> | null;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [blockedUsersRevision, setBlockedUsersRevision] = useState(0);

  useEffect(() => {
    if (!accountId) return;

    let canceled = false;
    let loading = true;
    const updatesDuringLoad = new Map<string, RoomFriendshipStatus>();

    const onFriendState = (event: UpdateFriendshipStatusModel) => {
      const outgoing = event.requesterId === accountId;
      if (!outgoing && event.receiverId !== accountId) return;

      const otherId = outgoing ? event.receiverId : event.requesterId;
      const status = event.friendshipStatus === "Accepted" ? "friends"
        : event.friendshipStatus === "Declined" ? "none"
        : outgoing ? "outgoing" : "incoming";

      if (loading) updatesDuringLoad.set(otherId, status);
      setLookup((current) => {
        if (current?.accountId !== accountId || !current.statuses) return current;
        const statuses = new Map(current.statuses);
        updateStatus(statuses, otherId, status);
        return { accountId, statuses };
      });
    };

    connection?.on("UpdateFriendState", onFriendState);

    void getFriends().then((friends) => {
      if (canceled) return;
      const statuses = new Map<string, RoomFriendshipStatus>();
      for (const friend of friends) {
        if (friend.status === "Accepted") statuses.set(friend.userId, "friends");
        if (friend.status === "Pending") {
          statuses.set(friend.userId, friend.requestedByAccountId === accountId ? "outgoing" : "incoming");
        }
      }

      for (const [userId, status] of updatesDuringLoad) updateStatus(statuses, userId, status);
      setLookup({ accountId, statuses });
    }).catch(() => {
      if (!canceled) setLookup({ accountId, statuses: null });
    }).finally(() => {
      loading = false;
      updatesDuringLoad.clear();
    });

    return () => {
      canceled = true;
      connection?.off("UpdateFriendState", onFriendState);
    };
  }, [accountId, attempt, connection]);

  const canManageBlocks = !!accountId && room?.leaderAccountId === accountId;
  const service = connection && room && canManageBlocks ? roomRealtimeService(connection) : undefined;
  const leaderId = room?.leaderAccountId;
  const orderedUsers = [...roomUsers].sort((first, second) =>
    Number(second.userId === leaderId) - Number(first.userId === leaderId),
  );
  const currentLookup = lookup?.accountId === accountId ? lookup : undefined;

  function onStatusChange(userId: string, previous: RoomFriendshipStatus, status: RoomFriendshipStatus) {
    setLookup((current) => {
      if (current?.accountId !== accountId || !current?.statuses) return current;
      if ((current.statuses.get(userId) ?? "none") !== previous) return current;
      const statuses = new Map(current.statuses);
      updateStatus(statuses, userId, status);
      return { ...current, statuses };
    });
  }

  return (
    <>
      {accountId && !currentLookup && <p role="status" className="p-2 text-xs">Loading friendship statuses…</p>}
      {currentLookup?.statuses === null && (
        <p role="status" className="p-2 text-xs">
          Could not load friendship statuses.{" "}
          <button type="button" className="underline" onClick={() => {
            setLookup(undefined);
            setAttempt((value) => value + 1);
          }}>Retry</button>
        </p>
      )}
      {canManageBlocks && connection && room && (

        <BlockedRoomUsersModal key={room.id} roomId={room.id} connection={connection}
          revision={blockedUsersRevision} />
      )}
      <ul aria-label="Connected users" className="space-y-1 px-2 py-1">
        {orderedUsers.map((user) => (
          <RoomUserTabItem
            key={user.userId}
            userRoom={user}
            isSelf={user.userId === accountId}
            onKick={service && room && user.userId !== accountId
              ? async () => {
                await service.kickUser(room.id, user.userId);
                setBlockedUsersRevision((revision) => revision + 1);
              }
              : undefined}
            status={currentLookup?.statuses ? currentLookup.statuses.get(user.userId) ?? "none" : undefined}
            onStatusChange={onStatusChange}
          />
        ))}
      </ul>
    </>
  );
}
