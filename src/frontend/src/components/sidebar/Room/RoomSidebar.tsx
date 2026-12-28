import { useState } from "react";
import { AiOutlineClose } from "react-icons/ai";
import { useDesktopLayout } from "../../../hooks/useDesktopLayout";
import RoomChat from "./RoomChat";
import RoomUsersTab from "./RoomUsersTab";

export default function RoomSidebar({
  videoMuted,
  onUnmute,
}: {
  videoMuted: boolean;
  onUnmute: () => void;
}) {
  const isDesktop = useDesktopLayout();
  const [activeTab, setActiveTab] = useState<"chat" | "users">("chat");
  const [desktopOpen, setDesktopOpen] = useState(false);
  const isOpen = !isDesktop || desktopOpen;

  return (
    <>
      <div
        data-room-sidebar-open={isOpen ? "" : undefined}
        className={`navigation-surface room-sidebar z-10 min-h-0 flex-1 flex-col overflow-hidden md:w-70 md:flex-none
          ${isOpen ? "flex" : "hidden"}`}
      >
        <div className="flex shrink-0 items-center bg-black/5">
          <button
            type="button"
            aria-label="Close chat"
            onClick={() => setDesktopOpen(false)}
            className="hidden cursor-pointer px-2 hover:text-white md:block"
          >
            <AiOutlineClose size={18} />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            aria-pressed={activeTab === "chat"}
            className="room-tab"
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("users")}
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

      {!isOpen && (
        <button
          type="button"
          onClick={() => setDesktopOpen(true)}
          className="fixed top-15 right-4 z-50 cursor-pointer rounded-md bg-navigation px-2 py-1 shadow-lg hover:bg-navigation-hover"
        >
          Open Chat
        </button>
      )}
    </>
  );
}
