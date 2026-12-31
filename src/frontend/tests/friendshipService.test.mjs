import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());

const { api } = await vite.ssrLoadModule("/src/services/api.ts");
const { getFriends, sendFriendshipRequest, acceptFriendshipRequest, declineFriendshipRequest } =
  await vite.ssrLoadModule("/src/services/friendshipService.ts");

test("bulk lookup and friend request actions use the existing friendship endpoints", async () => {
  const requests = [];
  const originalAdapter = api.defaults.adapter;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null },
  });

  api.defaults.adapter = async (config) => {
    requests.push({ method: config.method, url: config.url });
    return { config, data: null, headers: {}, status: 200, statusText: "OK" };
  };

  try {
    await getFriends();
    await sendFriendshipRequest("recipient");
    await acceptFriendshipRequest("requester");
    await declineFriendshipRequest("requester");
    assert.deepEqual(requests, [
      { method: "get", url: "/friendship/all" },
      { method: "post", url: "/friendship/requests/send/recipient" },
      { method: "put", url: "/friendship/requests/accept/requester" },
      { method: "delete", url: "/friendship/remove/requester" },
    ]);
  } finally {
    api.defaults.adapter = originalAdapter;
    if (originalStorage) {
      Object.defineProperty(globalThis, "localStorage", originalStorage);
    } else {
      delete globalThis.localStorage;
    }
  }
});
