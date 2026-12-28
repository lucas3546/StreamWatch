export default function MutedVideoBadge({ onUnmute }: { onUnmute: () => void }) {
  return (
    <button
      type="button"
      onClick={onUnmute}
      className="pointer-events-auto cursor-pointer rounded-md bg-red-900/75 px-2.5 py-1 text-xs font-medium text-red-100 hover:bg-red-800/90"
    >
      Video is muted <span className="underline">(click here to unmute)</span>
    </button>
  );
}
