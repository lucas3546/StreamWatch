import type { IconType } from "react-icons";
import { useNavigate } from "react-router";
import Icon from "../icon/Icon";
import { useLocation } from "react-router";
import ProfilePic from "../avatar/ProfilePic";

interface SidebarItemLinkProps {
  icon: IconType;
  thumbnailUrl?: string;
  userName?: string;
  label: string;
  iconSize?: number;
  href?: string;
}

export default function SidebarItemLink({
  icon,
  thumbnailUrl,
  userName,
  label,
  iconSize = 20,
  href,
}: SidebarItemLinkProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const isActive = href && location.pathname === href;

  const onClickLink = (e: React.MouseEvent) => {
    e.preventDefault();

    if (href) {
      navigate(href);
    } else {
      console.log("si");
    }
  };

  return (
    <button
      onClick={onClickLink}
      aria-current={isActive ? "page" : undefined}
      className={`sidebar-link ${isActive ? "bg-primary/20 text-accent hover:bg-primary/25" : ""}`}
    >
      {thumbnailUrl || userName ? (
        <ProfilePic
          userName={userName}
          fileUrl={thumbnailUrl}
          size={iconSize}
        ></ProfilePic>
      ) : (
        <Icon icon={icon} size={iconSize} />
      )}

      <span className="truncate">{label}</span>
    </button>
  );
}
