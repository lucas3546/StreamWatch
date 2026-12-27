export interface RoomChatMessageType {
  id: string;
  userName: string;
  userId: string;
  profilePicUrl?: string | null;
  text: string;
  fromMe: boolean;
  countryCode: string;
  countryName: string;
  isNotification: boolean;
  image?: string | null;
  replyToMessageId?: string | null;
  isWhisper: boolean;
}
