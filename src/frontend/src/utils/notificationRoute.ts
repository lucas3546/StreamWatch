import type { NotificationModel } from "../components/types/NotificationModel";

export function getNotificationRoute(
  notification: Pick<NotificationModel, "type" | "payload" | "fromUserId">,
): string | undefined {
  if (notification.type === "RoomInvitation") {
    const roomId = notification.payload?.trim();
    return roomId ? `/room/${encodeURIComponent(roomId)}` : undefined;
  }

  return `/profile/${notification.fromUserId}`;
}
