import { useCategoryStore } from "../../stores/categoryStore";
import { AiFillYoutube } from "react-icons/ai";
import Icon from "../icon/Icon";
import { BiSolidUser } from "react-icons/bi";
import { Link } from "react-router";
import ReportModal from "../modals/ReportModal";
import { IoFlagOutline } from "react-icons/io5";

const categoryColors = [
  "bg-violet-400/15 text-violet-200",
  "bg-orange-400/15 text-orange-200",
  "bg-rose-400/15 text-rose-200",
  "bg-pink-400/15 text-pink-200",
  "bg-blue-400/15 text-blue-200",
  "bg-emerald-400/15 text-emerald-200",
  "bg-fuchsia-400/15 text-fuchsia-200",
  "bg-amber-400/15 text-amber-200",
  "bg-neutral-400/15 text-neutral-200",
];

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
  const categories = useCategoryStore(state => state.categories);
  const index = categories.findIndex(item => item.id === category);
  const categoryName = categories[index]?.name ?? "—";
  const categoryColor = categoryColors[index % categoryColors.length] ?? "bg-slate-400/15 text-slate-200";
  const isYouTube = provider?.toLowerCase() === "youtube";
  const providerName = isYouTube ? "YouTube" : "StreamWatch";
  const providerColor = isYouTube
    ? "bg-red-400/15 text-red-200"
    : "bg-cyan-400/15 text-cyan-200";

  return (
    <div
      className="group relative min-w-0 overflow-hidden rounded-lg bg-neutral-900
                 motion-safe:transition-transform motion-safe:duration-300
                 motion-safe:[@media(hover:hover)]:hover:scale-[1.02]"
    >
      <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex items-center justify-between gap-1 md:gap-2">
        <div className="inline-flex min-w-0 items-center divide-x divide-defaultbordercolor overflow-hidden rounded-md border border-defaultbordercolor bg-neutral-900/95 text-xs font-medium text-neutral-200">
          <span className={`truncate px-1 leading-6 md:px-2 ${categoryColor}`}>
            {categoryName}
          </span>
          <span
            role="img"
            aria-label={providerName}
            title={providerName}
            className={`grid h-6 shrink-0 place-items-center px-1 md:px-2 ${providerColor}`}
          >
            {isYouTube ? <Icon icon={AiFillYoutube} size={17} /> : "S"}
          </span>
          <span className="flex h-6 shrink-0 items-center gap-1 px-1 tabular-nums md:px-2">
            <Icon icon={BiSolidUser} size={13} />
            {connectedUsers}
          </span>
        </div>

        <div className="pointer-events-auto shrink-0 self-start">
          <ReportModal
            reportTargetId={roomId}
            reportType="Room"
            openButtonClassname="
              grid size-7 cursor-pointer md:size-8 place-items-center rounded-lg bg-black/70 shadow-md backdrop-blur-sm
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
        <div className="relative aspect-[5/4] w-full overflow-hidden">
          <img
            src={thumbnailUrl || "/nopreview.jpg"}
            alt={title}
            onError={(e) => {
              if (e.currentTarget.getAttribute("src") !== "/nopreview.jpg") {
                e.currentTarget.src = "/nopreview.jpg";
              }
            }}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 pb-2 pt-4 md:px-3 md:pb-2.5 md:pt-6">
            <p
              title={title}
              className="line-clamp-2 text-sm font-extrabold leading-tight md:text-xl md:leading-6 text-white [overflow-wrap:anywhere]
                         [text-shadow:0_2px_20px_#000,0_1px_4px_#000,2px_0_2px_#000,-2px_0_2px_#000,0_2px_2px_#000,0_-2px_2px_#000]"
            >
              {!isPublic && (
                <span className="mr-1.5 inline-block rounded-md border border-defaultbordercolor bg-neutral-900/95 px-1.5 py-0.5 text-xs font-medium leading-4 text-neutral-200 [text-shadow:none]">
                  Private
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
