import type { HubConnection } from "@microsoft/signalr";
import { useRoomStore } from "../stores/roomStore";
import type { RoomChatMessageType } from "../components/types/RoomMessageType";

export class RoomHubChatHandlers {
  private connection: HubConnection;
  private userId: string;
  private store = useRoomStore.getState();
  constructor(connection: HubConnection, userId: string) {
    this.connection = connection;
    this.userId = userId;
  }

  private onReceiveMessage = (chatMessage: RoomChatMessageType) => {
    console.log("Received chat message:", chatMessage);
    if (this.userId === chatMessage.userId) {
      chatMessage.fromMe = true;
    }
    this.store.addChatMessage(chatMessage);
  };

  public registerAll() {
    this.connection.on("ReceiveMessage", this.onReceiveMessage);
  }

  public unregisterAll() {
    this.connection.off("ReceiveMessage", this.onReceiveMessage);
  }
}
