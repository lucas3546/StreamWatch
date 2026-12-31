import { useLayoutEffect, useRef, useState } from "react";
import { AiOutlineArrowDown } from "react-icons/ai";
import { useUser } from "../../../contexts/UserContext";
import { useRoomStore } from "../../../stores/roomStore";
import RoomChatInputMessage from "./Chat/RoomChatInputMessage";
import type { SelectedMessageType } from "../../types/SelectedMessageType";
import RoomChatMessage from "./Chat/RoomChatMessage";
import MutedVideoBadge from "../../badge/MutedVideoBadge";

function isScrolledToBottom({ scrollHeight, clientHeight, scrollTop }: HTMLDivElement) {
  // Allow for fractional scroll positions at different zoom levels.
  return scrollHeight - clientHeight - scrollTop <= 2;
}

export default function RoomChat({
  videoMuted,
  onUnmute,
}: {
  videoMuted: boolean;
  onUnmute: () => void;
}) {
  const { user } = useUser();
  const roomUsers = useRoomStore((state) => state.roomUsers);
  const roomPictures = new Map(roomUsers.map((member) => [member.userId, member.profilePic]));
  const chatMessages = useRoomStore((state) => state.chatMessages);
  const messagesById = new Map(chatMessages.map((message) => [message.id, message]));
  const isLeader = useRoomStore((state) => state.isLeader);
  const [selectedMessage, setSelectedMessage] = useState<SelectedMessageType>();
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);

  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    const messages = messagesRef.current;
    if (!viewport || !messages) return;

    const syncScroll = () => {
      if (!viewport.clientHeight) return;
      if (isAtBottom) {
        viewport.scrollTop = viewport.scrollHeight;
      } else if (isScrolledToBottom(viewport)) {
        setIsAtBottom(true);
      }
    };

    syncScroll();
    const observer = new ResizeObserver(syncScroll);
    observer.observe(viewport);
    observer.observe(messages);
    return () => observer.disconnect();
  }, [isAtBottom]);

  const onSelectMessage = (id: string, userName: string, content: string) => {
    const obj: SelectedMessageType = {
      id: id,
      userName: userName,
      content: content,
    };

    setSelectedMessage(obj);
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-semibackground">
        <div className="relative flex-1 min-h-0">
          <div
            ref={scrollRef}
            className="h-full overflow-y-auto px-3 py-3"
            onScroll={(event) => setIsAtBottom(isScrolledToBottom(event.currentTarget))}
          >
            <div ref={messagesRef} className="flex flex-col gap-3">
              {chatMessages.map((msg) => (
                <RoomChatMessage
                  key={msg.id}
                  msg={msg}
                  replyMessage={msg.replyToMessageId ? messagesById.get(msg.replyToMessageId) : undefined}
                  profilePicUrl={
                    (msg.fromMe && user?.picture) ||
                    msg.profilePicUrl ||
                    roomPictures.get(msg.userId)
                  }
                  onSelectedMessage={onSelectMessage}
                />
              ))}
            </div>
          </div>
          {!isAtBottom && (
            <button
              type="button"
              aria-label="Jump to latest message"
              onClick={() => setIsAtBottom(true)}
              className="absolute bottom-3 right-4 grid size-9 cursor-pointer place-items-center rounded-full border border-neutral-600 bg-neutral-800 text-white shadow-lg hover:bg-neutral-700"
            >
              <AiOutlineArrowDown size={18} />
            </button>
          )}
        </div>
      </div>
      <div className="md:min-h-4 md:shrink-0 p-1 mt-1 md:bg-navigation">
        <p className="text-[12px] text-neutral-200 text-center">
          Type <span className="bg-neutral-700 rounded-full">/wh &lt;username&gt; &lt;message&gt;</span>{" "} to send a whisper.
        </p>
        {isLeader && (
          <p className="hidden md:block md:text-[12px] md:text-yellow-400 md:mt-1 md:text-center">
            ★ You are the leader of this room ★
          </p>
        )}
        {videoMuted && (
          <div className="mt-1 flex justify-center md:hidden">
            <MutedVideoBadge onUnmute={onUnmute} />
          </div>
        )}
      </div>
      <RoomChatInputMessage
        selectedMessage={selectedMessage}
        setSelectedMessage={setSelectedMessage}
      ></RoomChatInputMessage>
    </>
  );
}
