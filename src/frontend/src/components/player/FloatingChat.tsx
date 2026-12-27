import { useCallback, useEffect, useState } from "react";
import { useRoomStore } from "../../stores/roomStore";
import type { RoomChatMessageType } from "../types/RoomMessageType";
import styles from "./video-layout.module.css";

const maxMessages = 4;
const lifetimeMs = 6000;

export default function FloatingChat() {
  const [messages, setMessages] = useState<RoomChatMessageType[]>([]);

  useEffect(() => {
    // Subscribe to appends only. The store already contains the room history.
    return useRoomStore.subscribe(({ chatMessages }, previous) => {
      if (chatMessages.length <= previous.chatMessages.length) return;

      const message = chatMessages[chatMessages.length - 1];
      if (message.fromMe || message.isNotification || message.isWhisper) return;
      if (previous.chatMessages.some((item) => item.id === message.id)) return;

      setMessages((current) => [...current, message].slice(-maxMessages));
    });
  }, []);

  const expire = useCallback((id: string) => {
    setMessages((current) => current.filter((message) => message.id !== id));
  }, []);

  return (
    <div className={styles.chat} inert aria-hidden="true">
      {messages.map((message) => (
        <FloatingMessage key={message.id} message={message} onExpire={expire} />
      ))}
    </div>
  );
}

interface FloatingMessageProps {
  message: RoomChatMessageType;
  onExpire: (id: string) => void;
}

function FloatingMessage({ message, onExpire }: FloatingMessageProps) {
  const { id, userName, image, text } = message;

  useEffect(() => {
    const timer = window.setTimeout(() => onExpire(id), lifetimeMs);
    return () => window.clearTimeout(timer);
  }, [id, onExpire]);

  return (
    <div className={styles.message} style={{ animationDuration: `${lifetimeMs}ms` }}>
      <div className="truncate font-semibold">{userName}</div>
      {image && (
        <img
          src={image}
          alt="Shared image"
          className="mt-1 block max-h-20 max-w-full rounded-md object-contain"
        />
      )}
      <div className="line-clamp-3 whitespace-pre-wrap text-neutral-200 [overflow-wrap:anywhere]">
        {text}
      </div>
    </div>
  );
}
