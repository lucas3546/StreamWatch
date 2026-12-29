import { AiOutlineClose } from "react-icons/ai";
import RoomChat from "./RoomChat";
import RoomUsersTab from "./RoomUsersTab";

export type RoomSidebarTab = "chat" | "users";

export default function RoomSidebar({
  videoMuted,
  onUnmute,
  activeTab,
  onTabChange,
  onClose,
}: {
  videoMuted: boolean;
  onUnmute: () => void;
  activeTab: RoomSidebarTab;
  onTabChange: (tab: RoomSidebarTab) => void;
  onClose: () => void;
}) {
  return (
    <div
      data-room-sidebar-open=""
      className="navigation-surface room-sidebar z-10 flex min-h-0 flex-1 flex-col overflow-hidden md:w-70 md:flex-none"
    >
      <div className="flex shrink-0 items-center bg-black/5">
        <button
          type="button"
          aria-label="Close chat"
          onClick={onClose}
          className="hidden cursor-pointer px-2 hover:text-white md:block"
        >
          <AiOutlineClose size={18} />
        </button>

        <button
          type="button"
          onClick={() => onTabChange("chat")}
          aria-pressed={activeTab === "chat"}
          className="room-tab"
        >
          Chat
        </button>
        <button
          type="button"
          onClick={() => onTabChange("users")}
          aria-pressed={activeTab === "users"}
          className="room-tab"
        >
          Users
        </button>
      </div>

      <div
        className={`relative min-h-0 flex-1 flex-col overflow-hidden bg-semibackground md:bg-navigation
          ${activeTab === "chat" ? "flex" : "hidden"}`}
      >
        <RoomChat videoMuted={videoMuted} onUnmute={onUnmute} />
      </div>

      <div className={activeTab === "users" ? "min-h-0 flex-1 overflow-y-auto" : "hidden"}>
        <RoomUsersTab />
      </div>
    </div>
  );
}
