import { FaCrown } from "react-icons/fa";
import ProfilePic from "../../avatar/ProfilePic";
import type { BasicUserRoomModel } from "../../types/BasicUserRoomModel";
import { HiCheck, HiDotsVertical, HiUserAdd, HiX } from "react-icons/hi";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";

import Icon from "../../icon/Icon";
import { useState } from "react";
import {
  acceptFriendshipRequest,
  declineFriendshipRequest,
  sendFriendshipRequest,
} from "../../../services/friendshipService";
import { useRoomStore } from "../../../stores/roomStore";
import { Link } from "react-router";

export type RoomFriendshipStatus = "none" | "friends" | "outgoing" | "incoming";

interface RoomUserTabItemProps {
  userRoom: BasicUserRoomModel;
  isSelf: boolean;
  onKick?: () => Promise<void>;
  status?: RoomFriendshipStatus;
  onStatusChange: (userId: string, previous: RoomFriendshipStatus, status: RoomFriendshipStatus) => void;
}

const actionClass = "inline-flex size-7 items-center justify-center rounded-md text-neutral-300 transition-colors hover:bg-neutral-700 hover:text-white focus-visible:outline-2 focus-visible:outline-neutral-400 disabled:opacity-50";

export default function RoomUserTabItem({ userRoom, isSelf, status, onStatusChange, onKick }: RoomUserTabItemProps) {
  const room = useRoomStore((state) => state.room);
  const isLeader = userRoom.userId === room?.leaderAccountId;
  const [kicking, setKicking] = useState(false);
  const [kickFailed, setKickFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failedStatus, setFailedStatus] = useState<RoomFriendshipStatus>();

  async function updateFriendship(action: (id: string) => Promise<unknown>, next: RoomFriendshipStatus) {
    if (busy || !status) return;

    setBusy(true);
    setFailedStatus(undefined);
    try {
      await action(userRoom.userId);
      onStatusChange(userRoom.userId, status, next);
    } catch {
      setFailedStatus(status);
    } finally {
      setBusy(false);
    }
  }

  async function kickUser() {
    if (!onKick || kicking) return;

    if (!window.confirm(`Kick and block ${userRoom.userName} from this room?`)) return;

    setKicking(true);
    setKickFailed(false);
    try {
      await onKick();
    } catch {
      setKickFailed(true);
    } finally {
      setKicking(false);
    }
  }

  return (
    <li className="rounded-lg hover:bg-white/5 focus-within:bg-white/5">
      <Menu>
        <div className="flex min-h-11 items-center gap-2 p-2">
          <Link
            to={`/profile/${userRoom.userId}`}
            className="flex min-w-0 flex-1 items-center gap-2 rounded text-sm font-medium text-neutral-100 hover:underline focus-visible:outline-2"
          >
            <span className={`relative shrink-0 rounded-full ${isLeader ? "ring-1 mt-3 ring-amber-400 ring-offset-2 ring-offset-neutral-800" : ""}`}>
              {isLeader && (
                <FaCrown
                  role="img"
                  aria-label="Room leader"
                  className="pointer-events-none absolute -top-3.5 left-1/2 size-2.5 -translate-x-1/2 text-amber-400"
                />
              )}
              <ProfilePic userName={userRoom.userName} fileUrl={userRoom.profilePic} />
            </span>
            <span className="truncate" title={userRoom.userName}>{userRoom.userName}</span>
          </Link>

          <div className="flex shrink-0 items-center gap-1 text-xs">
            {isSelf && <span className="text-neutral-400">You</span>}
            {!isSelf && status === "friends" && (
              <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-emerald-300">Friends</span>
            )}
            {!isSelf && status === "outgoing" && <span className="text-neutral-400">Request sent</span>}
            {!isSelf && status === "incoming" && (
              <>
                <button type="button" disabled={busy}
                  aria-label={`Accept friend request from ${userRoom.userName}`}
                  className="rounded-md bg-emerald-400/10 px-2 py-1 text-emerald-300 hover:bg-emerald-400/20 focus-visible:outline-2 disabled:opacity-50"
                  onClick={() => void updateFriendship(acceptFriendshipRequest, "friends")}>
                  <HiCheck size={14} className="mr-1 inline-block" aria-hidden="true" />
                  Accept
                </button>
                <button type="button" disabled={busy} className={actionClass}
                  aria-label={`Decline friend request from ${userRoom.userName}`} title="Decline friend request"
                  onClick={() => void updateFriendship(declineFriendshipRequest, "none")}>
                  <Icon icon={HiX} size={15} />
                </button>
              </>
            )}
            {!isSelf && status === "none" && (
              <button type="button" disabled={busy} className={actionClass}
                aria-label={`Send friend request to ${userRoom.userName}`} title="Send friend request"
                onClick={() => void updateFriendship(sendFriendshipRequest, "outgoing")}>
                <Icon icon={HiUserAdd} size={17} />
              </button>
            )}
            {onKick && (
              <MenuButton className={actionClass} disabled={kicking}
                aria-label={`Moderation actions for ${userRoom.userName}`} title="Moderation actions">
                <Icon icon={HiDotsVertical} size={16} />
              </MenuButton>
            )}
          </div>
        </div>
        {onKick && (
          <MenuItems
            anchor={{ to: "bottom end", gap: 4, padding: 8 }}
            modal={false}
            portal
            className="z-40 rounded-md border border-defaultbordercolor bg-neutral-900 p-1 shadow-lg focus:outline-none"
          >
            <MenuItem>
              <button type="button" disabled={kicking}
                className="rounded px-3 py-1.5 text-left text-xs text-red-300 data-focus:bg-red-400/10"
                onClick={() => void kickUser()}>
                Kick &amp; Block
              </button>
            </MenuItem>
          </MenuItems>
        )}
      </Menu>
      {kickFailed && onKick && <p role="alert" className="px-2 pb-2 text-xs text-red-300">Could not block user.</p>}
      {!isSelf && status && failedStatus === status && (
        <p role="alert" className="px-2 pb-2 text-xs text-red-300">Friendship action failed. Try again.</p>
      )}
    </li>
  );
}
