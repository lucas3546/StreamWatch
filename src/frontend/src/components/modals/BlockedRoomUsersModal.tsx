import type { HubConnection } from "@microsoft/signalr";
import { useEffect, useState } from "react";
import { roomRealtimeService, type BlockedRoomUser } from "../../services/roomRealtimeService";
import { HiChevronRight, HiShieldExclamation } from "react-icons/hi";
import BaseModal from "./BaseModal";

interface BlockedRoomUsersModalProps {
  connection: HubConnection;
  roomId: string;
  revision: number;
}

export default function BlockedRoomUsersModal({ connection, roomId, revision }: BlockedRoomUsersModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [users, setUsers] = useState<BlockedRoomUser[] | null>(null);
  const [pendingId, setPendingId] = useState<string>();
  const [error, setError] = useState<string>();
  const [openCount, setOpenCount] = useState(0);

  useEffect(() => {
    let active = true;
    roomRealtimeService(connection).getBlockedUsers(roomId).then((result) => {
      if (active) {
        setUsers(result);
        setError(undefined);
      }
    }).catch(() => {
      if (active) {
        setUsers(null);
        setError("Could not load blocked users.");
      }
    });
    return () => { active = false; };
  }, [connection, openCount, revision, roomId]);

  async function unblock(accountId: string) {
    if (pendingId) return;

    setPendingId(accountId);
    setError(undefined);
    try {
      await roomRealtimeService(connection).unblockUser(roomId, accountId);
      setUsers((current) => current?.filter((user) => user.accountId !== accountId) ?? null);
    } catch {
      setError("Could not unblock this user. Try again.");
    } finally {
      setPendingId(undefined);
    }
  }

  return (
    <BaseModal
      title="Blocked users"
      blurBackground
      isOpen={isOpen}
      setIsOpen={(open) => {
        if (open) {
          setUsers(null);
          setError(undefined);
          setOpenCount((count) => count + 1);
        }
        setIsOpen(open);
      }}
      openButtonContent={(
        <>
          <HiShieldExclamation size={17} className="shrink-0 text-amber-300" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-left">Blocked users</span>
          {users !== null && <span className="rounded-full bg-neutral-700 px-2 tabular-nums">{users.length}</span>}
          <HiChevronRight size={15} className="shrink-0 text-neutral-400" aria-hidden="true" />
        </>
      )}
      openButtonClassname="mx-2 mt-2 mb-1 flex w-[calc(100%-1rem)] cursor-pointer items-center gap-2 rounded-lg border border-defaultbordercolor bg-neutral-800/70 px-2.5 py-2 text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-neutral-400"
    >
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {users === null && !error && <p role="status">Loading blocked users…</p>}
      {users?.length === 0 && <p>No users are blocked from this room.</p>}
      {!!users?.length && (
        <ul className="space-y-2">
          {users.map((user) => (
            <li key={user.accountId} className="flex items-center justify-between gap-2 text-left">
              <span className="min-w-0 truncate" title={user.userName}>{user.userName}</span>
              <button type="button" disabled={!!pendingId}
                className="rounded bg-neutral-700 px-2 py-1 text-sm hover:bg-neutral-600 disabled:opacity-50"
                onClick={() => void unblock(user.accountId)}>
                {pendingId === user.accountId ? "Unblocking…" : "Unblock"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </BaseModal>
  );
}
