import { useEffect, useState } from "react";
import { BASE_ORIGIN_URL } from "../utils/config";
import { SignalRContext } from "./SignalRContext";
import { HubConnectionBuilder, type HubConnection } from "@microsoft/signalr";

export const SignalRProvider = ({ children }: { children: React.ReactNode }) => {
  const [connection, setConnection] = useState<HubConnection | null>(null);
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    let disposed = false;
    let retry: ReturnType<typeof setTimeout>;
    const hub = new HubConnectionBuilder()
      .withUrl(BASE_ORIGIN_URL + "/hubs/streamwatch", {
        accessTokenFactory: () => localStorage.getItem("jwt") || "",
      })
      .withAutomaticReconnect()
      .build();

    const scheduleRetry = () => {
      if (disposed) return;
      setConnection(null);
      retry = setTimeout(start, 5000);
    };

    async function start() {
      try {
        await hub.start();
        if (!disposed) setConnection(hub);
      } catch (error) {
        if (!disposed) console.error("SignalR connection failed", error);
        scheduleRetry();
      }
    }

    hub.onreconnecting(() => {
      if (!disposed) setConnection(null);
    });
    hub.onreconnected(() => {
      if (!disposed) setConnection(hub);
    });
    hub.onclose(scheduleRetry);
    void start();
    return () => {
      disposed = true;
      clearTimeout(retry);
      void hub.stop();
    };
  }, [generation]);

  const reloadConnection = async () => {
    setConnection(null);
    setGeneration((value) => value + 1);
  };

  return (
    <SignalRContext.Provider value={{ connection, reloadConnection }}>
      {children}
    </SignalRContext.Provider>
  );
};
