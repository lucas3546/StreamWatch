import { useEffect, useRef } from "react";
import { useSignalR } from "../../hooks/useSignalR";
import { useCategoryStore } from "../../stores/categoryStore";
import ManageCategoriesModal from "../modals/ManageCategoriesModal";
import type { Dispatch, SetStateAction } from "react";
import { BiSolidCategory, BiSolidHome, BiTrendingUp } from "react-icons/bi";
import SidebarItemLink from "./SidebarItemlink";
import SidebarDropdown from "./SidebarDropdown";
import SidebarCategoriesItems from "./SidebarCategoriesItems";
import { FaUserFriends } from "react-icons/fa";
import { BiSolidVideos } from "react-icons/bi";
import { RxAvatar } from "react-icons/rx";
import { IoIosFlag } from "react-icons/io";
import { useUser } from "../../contexts/UserContext";
import { useNavigate } from "react-router";
import { GoLaw } from "react-icons/go";
import { MdOutlinePrivacyTip } from "react-icons/md";
import { MdLock } from "react-icons/md";
interface SidebarProps {
  sidebarIsOpen: boolean;
  setSidebarOpen: Dispatch<SetStateAction<boolean>>;
}

export default function Sidebar({
  sidebarIsOpen,
  setSidebarOpen,
}: SidebarProps) {
  const { user } = useUser();
  const navigate = useNavigate();
  const canModerate = user?.role === "Admin" || user?.role === "Mod";
  const { connection } = useSignalR();
  const connectedBefore = useRef(false);

  useEffect(() => {
    const { load, replace, status } = useCategoryStore.getState();
    if (status === "idle" || (connection && connectedBefore.current)) void load();
    if (!connection) return;
    connectedBefore.current = true;
    connection.on("CategoriesUpdated", replace);
    return () => connection.off("CategoriesUpdated", replace);
  }, [connection]);
  return (
    <>
      {sidebarIsOpen && (
        <div
          className="fixed inset-0 bg-basecolor opacity-45 z-40 md:hidden"
          onClick={() => setSidebarOpen((prev) => !prev)}
        />
      )}
      <aside
        inert={!sidebarIsOpen}
        className={`h-[100dvh] md:h-[calc(100dvh-56px)] flex flex-col navigation-surface shrink-0
              transition-normal duration-50 overflow-y-auto z-50
              fixed top-0 left-0 md:static md:top-auto md:left-auto items-center
              ${sidebarIsOpen ? "w-56 sidebar-open" : "w-0"}
            `}
      >
        <h1
          className="md:hidden m-2 p-1 cursor-pointer"
          onClick={() => navigate("/")}
        >
          <span className="wordmark text-2xl">StreamWatch</span>
        </h1>

        <div className="w-full">
          <SidebarItemLink
            icon={BiSolidHome}
            label="Home"
            href="/home"
          ></SidebarItemLink>
          <SidebarItemLink
            icon={BiTrendingUp}
            label="Trending"
            href="/trending"
          ></SidebarItemLink>
          <SidebarDropdown icon={BiSolidCategory} label="Categories">
            {canModerate && <ManageCategoriesModal />}
            <SidebarCategoriesItems />
          </SidebarDropdown>
        </div>
        {user && (
          <>
            <SidebarItemLink
              icon={FaUserFriends}
              label="Friends"
              href="/friends"
            ></SidebarItemLink>
            <SidebarItemLink
              icon={BiSolidVideos}
              label="Storage"
              href="/storage"
            ></SidebarItemLink>
          </>
        )}
        {canModerate && (
          <>
            <SidebarItemLink icon={IoIosFlag} label="Reports" href="/reports" />
            <SidebarItemLink
              icon={BiSolidVideos}
              label="Media review"
              href="/moderation/media"
            />
          </>
        )}
        <div className="mt-auto w-full">
          
          {user ? (
            <>
            {/* 
              <SidebarItemLink
                icon={AiFillSetting}
                label="Settings"
                href="/settings"
              ></SidebarItemLink>
              */}
              <SidebarItemLink
                icon={RxAvatar}
                thumbnailUrl={user.picture}
                userName={user.name}
                label="Account"
                href="/account"
              ></SidebarItemLink>
              
            </>
          ) : (
            <>
              <SidebarItemLink
                icon={MdLock}
                label="Auth"
                href="/login"
              ></SidebarItemLink>
            </>
          )}
          <SidebarItemLink
                icon={MdOutlinePrivacyTip}
                label="Privacy"
                href="/privacy-policy"
              ></SidebarItemLink>
              <SidebarItemLink
                icon={GoLaw}
                label="Terms (T&C)"
                href="/terms-and-conditions"
              ></SidebarItemLink>
        </div>
      </aside>
    </>
  );
}
