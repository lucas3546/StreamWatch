import { useLayoutEffect, useRef, useState } from "react";
import ProfilePic from "../../avatar/ProfilePic";
import type { BasicUserRoomModel } from "../../types/BasicUserRoomModel";

const size = 24;
const gap = 4;

export default function Voters({ voters }: { voters: BasicUserRoomModel[] }) {
  const row = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState(1);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setSlots(Math.max(1, Math.floor((entry.contentRect.width + gap) / (size + gap))));
    });
    observer.observe(row.current!);
    return () => observer.disconnect();
  }, []);

  const visible = voters.length > slots ? slots - 1 : voters.length;
  const hidden = voters.length - visible;

  function showNames(button: HTMLButtonElement) {
    const panel = popup.current;
    if (!panel) return;
    // Use the top layer so the scrollable playlist cannot clip the names.
    if (!panel.matches(":popover-open")) panel.showPopover();
    const bounds = button.getBoundingClientRect();
    panel.style.left = Math.max(4, Math.min(bounds.left, innerWidth - panel.offsetWidth - 4)) + "px";
    panel.style.top = (bounds.bottom + panel.offsetHeight < innerHeight
      ? bounds.bottom : bounds.top - panel.offsetHeight) + "px";
  }

  return (
    <div ref={row} className="mt-1 flex items-center" style={{ gap }}>
      {voters.slice(0, visible).map(member => (
        <ProfilePic key={member.userId} size={size} userName={member.userName} fileUrl={member.profilePic} />
      ))}
      {hidden > 0 && (
        <div
          className="relative"
          onMouseLeave={() => popup.current?.hidePopover()}
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) popup.current?.hidePopover();
          }}
        >
          <button
            type="button"
            className="flex size-6 items-center justify-center rounded-full bg-neutral-600 text-xs text-white"
            aria-label={`Show all voters, ${hidden} more`}
            onMouseEnter={event => showNames(event.currentTarget)}
            onFocus={event => showNames(event.currentTarget)}
            onClick={event => showNames(event.currentTarget)}
          >
            {hidden}
          </button>
          <div ref={popup} tabIndex={-1} popover="auto" className="fixed inset-auto m-0 max-h-[40dvh] max-w-[75vw] overflow-auto rounded-lg bg-neutral-700 px-3 py-2 text-sm text-white shadow-lg">
            {voters.map(member => <div key={member.userId} className="break-words">{member.userName}</div>)}
          </div>
        </div>
      )}
    </div>
  );
}
