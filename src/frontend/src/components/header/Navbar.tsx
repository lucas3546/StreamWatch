import { IoIosRadio } from "react-icons/io";
import Icon from "../icon/Icon";
import { GiHamburgerMenu } from "react-icons/gi";
import { type Dispatch, type SetStateAction } from "react";
import { Link, useLocation, useParams, useNavigate } from "react-router";
import NotificationMenu from "./notifications/NotificationMenu";
import { useUser } from "../../contexts/UserContext";
import ReportsMenu from "./notifications/ReportsMenu";

interface NavbarProps {
  setSidebarOpen: Dispatch<SetStateAction<boolean>>;
}

export default function Navbar({ setSidebarOpen }: NavbarProps) {
  const { pathname } = useLocation();
  const { categoryName } = useParams();
  const page = categoryName || (pathname.startsWith("/rooms/create") ? "rooms/create" : pathname.split("/")[1]) || "home";
  const navigate = useNavigate();
  const { user } = useUser();

  const createRoomButtonClicked = (
    e: React.MouseEvent<HTMLButtonElement, MouseEvent>,
  ) => {
    e.preventDefault();

    navigate("rooms/create");
  };

  return (
    <div className="bg-basecolor/95 px-2 py-1 min-h-14 w-full grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] items-center border-b border-defaultbordercolor md:px-5">
      <div className="flex items-center gap-1 sm:gap-3">
        <button
          aria-label="Toggle navigation"
          onClick={() => setSidebarOpen((prev) => !prev)}
          className="p-2 rounded-md hover:bg-neutral-700/50 transition-colors cursor-pointer"
        >
          <Icon icon={GiHamburgerMenu} size={20} />
        </button>

        <Link to="/home" className="wordmark text-base sm:text-xl">
          StreamWatch
        </Link>
      </div>

      <span
        aria-current="page"
        className="current-page col-span-2 row-start-2 justify-self-center sm:col-span-1 sm:row-start-1 sm:col-start-2"
      >
        /{page}/
      </span>

      <div className="flex items-center justify-self-end gap-1 sm:gap-3">
        {(user?.role === "Admin" || user?.role === "Mod") && <ReportsMenu />}
        {user && <NotificationMenu />}

        <button
          onClick={createRoomButtonClicked}
          aria-label="Create room"
          className="primary-action max-sm:px-2"
        >
          <Icon icon={IoIosRadio} size={20} />
          <span className="hidden sm:inline">Create</span>
        </button>
      </div>
    </div>
  );
}
