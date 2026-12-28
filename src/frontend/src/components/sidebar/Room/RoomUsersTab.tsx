import { useRoomStore } from "../../../stores/roomStore";
import RoomUsertabItem from "./RoomUserTabItem";

export default function RoomUsersTab() {
  const roomUsers = useRoomStore((state) => state.roomUsers);

  return (
    <div>
      <ul>
        {roomUsers.map((user) => (
          <RoomUsertabItem key={user.userId} userRoom={user} />
        ))}
      </ul>
    </div>
  );
}
