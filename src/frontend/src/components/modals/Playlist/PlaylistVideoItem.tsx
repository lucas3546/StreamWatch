import type { PlaylistVideoItemModel } from "../../types/PlaylistVideoItemModel";
import { FaPlay } from "react-icons/fa";
import Icon from "../../icon/Icon";
import { FaPause } from "react-icons/fa";
import { useRoomStore } from "../../../stores/roomStore";
import type { BasicUserRoomModel } from "../../types/BasicUserRoomModel";
import Voters from "./Voters";

interface PlaylistVideoItemProps {
  voters: BasicUserRoomModel[];
  selected: boolean;
  disabled: boolean;
  item: PlaylistVideoItemModel;
  active: boolean;
  onClick: (itemId: string) => void;
}

export default function PlaylistVideoItem({
  item,
  voters,
  selected,
  disabled,
  active,
  onClick,
}: PlaylistVideoItemProps) {
  const isLeader = useRoomStore((state) => state.isLeader);
  const title = item.videoTitle?.trim() || item.videoUrl;
  return (
    <div className={`relative flex shrink-0 items-center gap-2 px-3 py-2 rounded border hover:bg-neutral-700
      ${selected ? "border-accent" : "border-defaultbordercolor"}`}>
      <button
        type="button"
        className="absolute inset-0 cursor-pointer disabled:cursor-default"
        disabled={disabled || (active && !isLeader)}
        aria-pressed={isLeader ? undefined : selected}
        aria-current={active}
        aria-label={title}
        title={title}
        onClick={() => onClick(item.id)}
      />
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
      <div className="min-w-7 flex-1 text-left">
        <span className="block truncate">{title}</span>
        {voters.length > 0 && <Voters voters={voters} />}
      </div>
      <span className="max-w-[30%] truncate text-xs">{item.userName}</span>
    </div>
  );
}
