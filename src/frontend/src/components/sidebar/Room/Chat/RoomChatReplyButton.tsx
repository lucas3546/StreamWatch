import { LiaReplySolid } from "react-icons/lia";

export default function RoomChatReplyButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      title="Reply"
      aria-label="Reply"
      onClick={onClick}
      className="self-center rounded-full p-1 cursor-pointer hover:bg-neutral-600"
    >
      <LiaReplySolid size={18} />
    </button>
  );
}
