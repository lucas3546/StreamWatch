import type { PlaylistVideoItemModel } from "../../types/PlaylistVideoItemModel";
import { FaPlay } from "react-icons/fa";
import Icon from "../../icon/Icon";
import { FaPause } from "react-icons/fa";
import { useRoomStore } from "../../../stores/roomStore";
interface PlaylistVideoItemProps {
  item: PlaylistVideoItemModel;
  active: boolean;
  onClick: (itemId: string) => void;
}

export default function PlaylistVideoItem({
  item,
  active,
  onClick,
}: PlaylistVideoItemProps) {
  const isLeader = useRoomStore((state) => state.isLeader);
  const title = item.videoTitle?.trim() || item.videoUrl;
  return (
    <div
      className={`flex items-center gap-2 px-3 py-2 cursor-pointer border-defaultbordercolor border-1 rounded-sm
              hover:bg-neutral-700`}
      onClick={() => onClick(item.id)}
      title={title}
    >
      {active ? (
        <div className="w-4 h-4 flex items-center justify-center shrink-0">
          <Icon icon={FaPause} size={15} />
        </div>
      ) : (
        <>
          {isLeader && (
            <div className="w-4 h-4 flex items-center justify-center shrink-0">
              <Icon icon={FaPlay} size={15} />
            </div>
          )}
        </>
      )}

      <img
        src={item.thumbnailUrl || "/nopreview.jpg"}
        alt=""
        onError={(e) => {
          if (e.currentTarget.getAttribute("src") === "/nopreview.jpg") return;
          e.currentTarget.src = "/nopreview.jpg";
        }}
        className="w-8 h-8 shrink-0 object-cover rounded"
      />
      <span className="min-w-0 flex-1 truncate">{title}</span>
      <span className="max-w-[30%] truncate text-xs">{item.userName}</span>
    </div>
  );
}
