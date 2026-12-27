import type { RoomChatMessageType } from "../../../types/RoomMessageType";
import ProfilePic from "../../../avatar/ProfilePic";
import { getUsernameColor } from "../../../../utils/userColors";
import { useNavigate } from "react-router";
import { LiaReplySolid } from "react-icons/lia";
import ReportModal from "../../../modals/ReportModal";
import { IoMdFlag } from "react-icons/io";
interface RoomChatMessageProps {
  msg: RoomChatMessageType;
  replyMessage?: RoomChatMessageType;
  profilePicUrl?: string;
  onSelectedMessage: (id: string, userName: string, text: string) => void;
}

export default function RoomChatMessage({
  msg,
  replyMessage,
  profilePicUrl,
  onSelectedMessage,
}: RoomChatMessageProps) {
  const navigate = useNavigate();
  const onReplyClicked = () => {
    {
      const el = document.getElementById(`msg-${msg.replyToMessageId}`);
      if (!el) return;

      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-neutral-500");

      setTimeout(() => {
        el.classList.remove("ring-2", "ring-neutral-500");
      }, 1000);
    }
  };

  return (
    <div
      id={`msg-${msg.id}`}
      key={msg.id}
      className={`flex gap-1 ${!msg.isNotification && msg.fromMe ? "flex-row-reverse" : "flex-row"}`}
    >
      {msg.isNotification ? (
        <div className="text-gray-300 text-center w-full">{msg.text}</div>
      ) : (
        <div
          className={`flex w-full gap-2 ${
            msg.fromMe ? "justify-end items-start" : "justify-start items-start"
          }`}
        >
          {!msg.fromMe && (
            <div className="flex-shrink-0">
              <ProfilePic
                userName={msg.userName}
                fileUrl={profilePicUrl}
                size={25}
              />
            </div>
          )}

          <div className="flex min-w-0 max-w-[80%] flex-col text-sm text-neutral-100">
            <div className={`flex min-w-0 items-center gap-2 ${msg.fromMe ? "justify-end text-right" : ""}`}>
              <div className={`flex min-w-0 flex-col ${msg.fromMe ? "items-end" : ""}`}>
                <div className="flex items-center gap-1">
                  <p
                    className={`${getUsernameColor(msg.userName)} truncate max-w-[120px] text-xs font-semibold ${!msg.fromMe && "cursor-pointer hover:underline"}`}
                    title={msg.userName}
                    onClick={() =>
                      !msg.fromMe && navigate(`/profile/${msg.userId}`)
                    }
                  >
                    {msg.userName}
                  </p>

                  {msg.countryCode && (
                    <img
                      src={`/flags2/${msg.countryCode.toUpperCase()}.svg`}
                      title={msg.countryName}
                      alt={msg.countryName ?? msg.countryCode}
                      className="size-3.5 shrink-0 rounded-full object-cover object-center"
                    />
                  )}
                </div>

                {msg.isWhisper && !msg.fromMe && (
                  <p className="text-[10px] text-amber-200/80">whisper to you</p>
                )}

                {msg.isWhisper && msg.fromMe && (
                  <p className="text-[10px] text-amber-200/80">
                    you whispered this to another user
                  </p>
                )}
              </div>
            </div>

            {msg.replyToMessageId && (
              <button
                type="button"
                disabled={!replyMessage}
                onClick={onReplyClicked}
                className="my-1 flex min-w-0 items-start gap-1.5 rounded-md border-l-2 border-neutral-500 bg-neutral-900/70 px-2 py-1.5 text-left text-xs enabled:cursor-pointer enabled:hover:bg-neutral-900 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <LiaReplySolid aria-hidden="true" className="mt-0.5 shrink-0 text-neutral-400" />
                <span className="block min-w-0">
                  <span className="block truncate font-medium text-neutral-200">
                    {replyMessage ? `Reply to ${replyMessage.userName}` : "Original message unavailable"}
                  </span>
                  {replyMessage && (
                    <span className="mt-0.5 block truncate text-neutral-400">
                      {replyMessage.text || (replyMessage.image ? "Image attachment" : "Message")}
                    </span>
                  )}
                </span>
              </button>
            )}

            {msg.image && (
              <img
                src={msg.image}
                className="mt-1 block h-auto max-w-full self-start rounded-md object-contain"
              />
            )}

            <p className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{msg.text}</p>
          </div>

          {msg.fromMe && (
            <div className="flex-shrink-0">
              <ProfilePic
                userName={msg.userName}
                fileUrl={profilePicUrl}
                size={25}
              />
            </div>
          )}
          {!msg.fromMe && (
            <div
              title="Reply"
              className="self-center hover:bg-neutral-600 rounded-full p-1 cursor-pointer"
              onClick={() => onSelectedMessage(msg.id, msg.userName, msg.text)}
            >
              <LiaReplySolid size={18}></LiaReplySolid>
            </div>
          )}
          {!msg.fromMe && (
            <ReportModal openButtonClassname="self-center hover:bg-neutral-600 rounded-full p-1 cursor-pointer ml-1" openButtonContent={<span title="Report"><IoMdFlag color="red" size={18}></IoMdFlag></span>} reportType="User" reportTargetId={msg.userId}></ReportModal>
          )}
        </div>
      )}
    </div>
  );
}
