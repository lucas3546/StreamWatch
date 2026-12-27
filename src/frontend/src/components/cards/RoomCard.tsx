import { AiFillYoutube } from "react-icons/ai";
import Icon from "../icon/Icon";
import { BiSolidUser } from "react-icons/bi";
import { Link } from "react-router";
import ReportModal from "../modals/ReportModal";
import { IoFlagOutline } from "react-icons/io5";

const categoryColors: Record<string, string> = {
  movies: "bg-violet-950",
  series: "bg-orange-900",
  music: "bg-rose-800",
  anime: "bg-pink-900",
  videos: "bg-red-950",
  sports: "bg-emerald-800",
  nsfw: "bg-fuchsia-900",
  podcasts: "bg-neutral-950",
  nothing: "bg-black",
};

interface RoomCardProps {
  roomId: string;
  thumbnailUrl: string;
  title: string;
  category: string;
  connectedUsers: number;
  provider: string;
  isPublic: boolean;
}
export default function RoomCard({
  roomId,
  thumbnailUrl,
  title,
  category,
  connectedUsers,
  provider,
  isPublic,
}: RoomCardProps) {
  const categoryColor = categoryColors[category.toLowerCase()] ?? "bg-accent text-neutral-950";
  const isYouTube = provider?.toLowerCase() === "youtube";
  const providerName = isYouTube ? "YouTube" : "StreamWatch";

  return (
    <div
      className="group relative min-w-0 overflow-hidden rounded-lg border border-defaultbordercolor bg-neutral-900
                 shadow-[0_4px_20px_-5px] shadow-accent/30 transition-[box-shadow,border-color] duration-300
                 hover:border-accent/60 hover:shadow-accent/55 focus-within:border-accent focus-within:shadow-accent/55"
    >
      <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex items-center justify-between gap-2">
        <div className="inline-flex min-w-0 items-center overflow-hidden rounded-full text-[11px] font-bold text-white shadow-md">
          <span className={`truncate px-2 leading-6 tracking-wide ${categoryColor}`}>
            {category.toUpperCase()}
          </span>
          <span
            role="img"
            aria-label={providerName}
            title={providerName}
            className={`grid h-6 w-7 shrink-0 place-items-center text-sm font-extrabold ${
              isYouTube ? "bg-[#ff0000]" : "bg-neutral-800"
            }`}
          >
            {isYouTube ? <Icon icon={AiFillYoutube} size={17} /> : "S"}
          </span>
          <span className="flex h-6 shrink-0 items-center gap-1 bg-black px-2 tabular-nums">
            <Icon icon={BiSolidUser} size={13} />
            {connectedUsers}
          </span>
        </div>

        <div className="pointer-events-auto shrink-0 self-start">
          <ReportModal
            reportTargetId={roomId}
            reportType="Room"
            openButtonClassname="
              grid size-8 cursor-pointer place-items-center rounded-lg bg-black/70 shadow-md backdrop-blur-sm
              opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100
              transition duration-200 hover:scale-105 hover:bg-neutral-800
            "
            openButtonContent={
              <span className="text-red-500">
                <Icon icon={IoFlagOutline} size={18} />
                <span className="sr-only">Report room</span>
              </span>
            }
          />
        </div>
      </div>

      <Link to={`/room/${roomId}`} className="block pointer-events-auto">
        <div className="relative flex w-full aspect-[4/3] items-center justify-center overflow-hidden">
          <img
            src={thumbnailUrl || "/nopreview.jpg"}
            alt={title}
            onError={(e) => {
              if (e.currentTarget.getAttribute("src") !== "/nopreview.jpg") {
                e.currentTarget.src = "/nopreview.jpg";
              }
            }}
            className="max-w-[90%] max-h-full object-contain transition-transform duration-300
                       group-hover:scale-105"
          />
          <div className="absolute inset-x-0 bottom-0 px-3 py-2.5">
            <p
              title={title}
              className="line-clamp-2 text-xl font-extrabold leading-6 text-white [overflow-wrap:anywhere]
                         [text-shadow:0_2px_20px_#000,0_1px_4px_#000,2px_0_2px_#000,-2px_0_2px_#000,0_2px_2px_#000,0_-2px_2px_#000]"
            >
              {!isPublic && (
                <span className="mr-1 animate-pulse rounded-full border border-red-500 px-1 text-xs text-red-400">
                  PRIVATE
                </span>
              )}
              {title}
            </p>
          </div>
        </div>
      </Link>
    </div>
  );
}
