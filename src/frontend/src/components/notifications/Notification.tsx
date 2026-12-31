import { useRef, useState } from "react";
import type { ToastContentProps } from "react-toastify";
import { FaUserCheck, FaUserFriends } from "react-icons/fa";
import { IoIosRadio } from "react-icons/io";
import { useNavigate } from "react-router";
import { acceptFriendshipRequest, declineFriendshipRequest } from "../../services/friendshipService";
import { generateProblemDetailsErrorToast } from "../../utils/toastGenerator";
import { getNotificationRoute } from "../../utils/notificationRoute";
import ProfilePic from "../avatar/ProfilePic";
import type { NotificationModel } from "../types/NotificationModel";

interface NotificationProps extends ToastContentProps {
  notification: NotificationModel;
  onRequestResolved: (id: string) => void;
}

const notificationContent = {
  FriendInvitation: { title: "New friend request", Icon: FaUserFriends },
  FriendRequestAccepted: { title: "Friend request accepted", Icon: FaUserCheck },
  RoomInvitation: { title: "Room invitation", Icon: IoIosRadio },
};

type RequestAction = "accept" | "decline";

export default function Notification({
  closeToast,
  notification,
  onRequestResolved,
}: NotificationProps) {
  const navigate = useNavigate();
  const [pendingAction, setPendingAction] = useState<RequestAction>();
  const submitting = useRef(false);
  const { id, fromUserId, fromUserName, pictureUrl, type } = notification;
  const { title, Icon } = notificationContent[type];

  const openNotification = () => {
    const route = getNotificationRoute(notification);
    if (!route) return;

    navigate(route);
    closeToast();
  };

  const respond = async (action: RequestAction) => {
    if (submitting.current) return;
    submitting.current = true;
    setPendingAction(action);

    try {
      if (action === "accept") {
        await acceptFriendshipRequest(fromUserId);
      } else {
        await declineFriendshipRequest(fromUserId);
      }
    } catch (error) {
      generateProblemDetailsErrorToast(error, "Could not respond to the friend request. Try again.");
      submitting.current = false;
      setPendingAction(undefined);
      return;
    }

    onRequestResolved(id);
    closeToast();
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <button
        type="button"
        onClick={openNotification}
        disabled={!!pendingAction}
        className="flex min-w-0 cursor-pointer items-center gap-3 rounded-md text-left hover:text-white disabled:cursor-default"
      >
        <span className="relative shrink-0">
          <ProfilePic userName={fromUserName} fileUrl={pictureUrl} size={36} />
          <span className="absolute -right-1 -bottom-1 rounded-full border border-defaultbordercolor bg-neutral-800 p-1 text-neutral-200">
            <Icon size={12} aria-hidden />
          </span>
        </span>
        <span className="min-w-0">
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-neutral-400">{fromUserName}</span>
        </span>
      </button>

      {type === "FriendInvitation" && (
        <div className="flex flex-wrap gap-2" aria-busy={!!pendingAction}>
          <button
            type="button"
            className="primary-action rounded-lg px-3 py-1.5"
            onClick={() => void respond("accept")}
            disabled={!!pendingAction}
          >
            {pendingAction === "accept" ? "Accepting…" : "Accept"}
          </button>
          <button
            type="button"
            className="cursor-pointer rounded-lg border border-defaultbordercolor px-3 py-1.5 text-sm font-semibold text-neutral-200 transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => void respond("decline")}
            disabled={!!pendingAction}
          >
            {pendingAction === "decline" ? "Declining…" : "Decline"}
          </button>
        </div>
      )}
    </div>
  );
}
