import { useEffect, useState } from "react";
import { AiOutlineClose } from "react-icons/ai";
import RoomChat from "./RoomChat";
import RoomUsersTab from "./RoomUsersTab";

export default function RoomSidebar() {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
  const [activeTab, setActiveTab] = useState<"chat" | "users">("chat");
  const [isOpen, setIsOpen] = useState(isMobile);

  //TO DO: Refactorize the entire responsive functionality in this component
  useEffect(() => {
    const handleResize = () => {
      const isMobile = window.innerWidth < 768;
      if (isMobile) {
        setIsOpen(true);
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div
      data-room-sidebar-open={isOpen ? "" : undefined}
      className={`flex-1 sm:max-w-[30%]  h-full md:flex-none md:ml-auto md:h-[calc(100vh-56px)] flex flex-col navigation-surface room-sidebar transition-all duration-300 overflow-hidden z-10
        ${isOpen ? " md:w-70" : "w-0"}`}
    >
      {/* Contenido del sidebar */}
      {isOpen && (
        <>
          <div className="flex items-center bg-black/5">
            {/* Botón para cerrar al lado de los tabs */}
            <button
              onClick={() => setIsOpen(false)}
              className="hidden cursor-pointer md:block px-2 hover:text-white"
            >
              <AiOutlineClose size={18} />
            </button>

            <button
              onClick={() => setActiveTab("chat")}
              aria-pressed={activeTab === "chat"}
              className="room-tab"
            >
              Chat
            </button>
            <button
              onClick={() => setActiveTab("users")}
              aria-pressed={activeTab === "users"}
              className="room-tab"
            >
              Users
            </button>
          </div>

          {activeTab === "chat" && (
            <div className="flex-1 flex flex-col min-h-0 bg-semibackground relative overflow-hidden md:bg-navigation">
              <RoomChat />
            </div>
          )}
          {activeTab === "users" && (
            <RoomUsersTab key={Date.now()}></RoomUsersTab>
          )}
        </>
      )}

      {/* Botón flotante cuando está cerrado */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="cursor-pointer fixed top-15 right-4 z-50 bg-navigation hover:bg-navigation-hover p-2 rounded-md shadow-lg"
        >
          Open Chat
        </button>
      )}
    </div>
  );
}
