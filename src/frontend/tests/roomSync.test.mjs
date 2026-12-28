// Run from src/frontend with node tests/roomSync.test.mjs
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { EventEmitter } from "node:events";
import { createServer } from "vite";

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());

const { RoomHubGeneralHandlers } = await vite.ssrLoadModule("/src/signalr/RoomHubGeneralHandlers.ts");
const { useRoomStore } = await vite.ssrLoadModule("/src/stores/roomStore.ts");
const { playbackTime } = await vite.ssrLoadModule("/src/hooks/useVideoSync.ts");
const room = {
  id: "room",
  leaderAccountId: "a",
  videoRevision: 1,
  playbackVersion: 3,
  currentVideoTime: 42,
  lastLeaderUpdateTime: 1000,
  isPaused: false,
  playlistVideoItems: [{ id: "one" }],
};
const state = useRoomStore.getState;
let hub;
let handlers;
beforeEach(() => {
  globalThis.document = { title: "" };
  state().reset();
  hub = new EventEmitter();
  hub.connectionId = "first";
  handlers = new RoomHubGeneralHandlers(hub, "b", room.id);
  handlers.registerAll();
  hub.emit("RoomJoined", room, [{ userId: "a" }, { userId: "b" }]);
});

test("only playing videos advance with elapsed server time", () => {
  assert.equal(playbackTime(room, 1450), 42.45);
  assert.equal(playbackTime(room, 900), 42);
  assert.equal(playbackTime({ ...room, isPaused: true }, 2000), 42);
});

test("metadata and leader changes preserve the player and position", () => {
  const key = state().playerKey;
  hub.emit("RoomUpdated", { title: "Updated" });
  hub.emit("RoomVideoStateUpdated", { id: room.id, playbackVersion: 4, videoRevision: 1, leaderAccountId: "b" });
  assert.equal(state().playerKey, key);
  assert.equal(state().room.currentVideoTime, 42);
  assert.equal(state().room.title, "Updated");
  assert.equal(state().isLeader, true);
  assert.equal(state().room.leaderAccountId, "b");
});

test("a new source resets playback even when its playlist entry has not arrived", () => {
  const key = state().playerKey;
  hub.emit("RoomVideoStateUpdated", {
    ...room, playbackVersion: 5, videoRevision: 2, playlistItemId: "two",
    videoUrl: "two.webm", currentVideoTime: 0, isPaused: true,
  });
  hub.emit("RoomVideoStateUpdated", room);
  hub.emit("RoomVideoStateUpdated", { ...room, id: "other", playbackVersion: 6 });
  assert.notEqual(state().playerKey, key);
  assert.equal(state().room.videoUrl, "two.webm");
  assert.equal(state().room.currentVideoTime, 0);
  assert.equal(state().room.isPaused, true);
});

test("rejoining replaces participants and playlist, and unregister removes only owned listeners", () => {
  const unrelated = () => {};
  hub.on("RoomVideoStateUpdated", unrelated);
  handlers.unregisterAll();
  assert.deepEqual(hub.listeners("RoomVideoStateUpdated"), [unrelated]);
  assert.equal(hub.listenerCount("RoomJoined"), 0);
  handlers.registerAll();
  hub.connectionId = "second";
  hub.emit("RoomJoined", { ...room, playlistVideoItems: [] }, [{ userId: "b" }]);
  assert.deepEqual(state().roomUsers, [{ userId: "b" }]);
  assert.deepEqual(state().playlistItems, []);
  assert.equal(state().playerKey, "second:1");
});

test("joins refresh subtitles and ordinary playback preserves them", () => {
  const subtitle = { url: "example.ass", format: "ass", language: "en", label: "English" };
  hub.emit("RoomJoined", { ...room, subtitle }, []);
  const key = state().playerKey;
  hub.emit("RoomVideoStateUpdated", { ...room, playbackVersion: 4 });
  assert.deepEqual(state().room.subtitle, subtitle);
  assert.equal(state().playerKey, key);
  const replacement = { ...subtitle, url: "replacement.ass" };
  hub.emit("RoomVideoStateUpdated", { ...room, videoRevision: 2, playbackVersion: 5, subtitle: replacement });
  assert.deepEqual(state().room.subtitle, replacement);
  hub.emit("RoomVideoStateUpdated", { ...room, videoRevision: 3, playbackVersion: 6, videoProvider: "YouTube" });
  assert.equal(state().room.subtitle, null);

  const youtubeKey = state().playerKey;
  hub.emit("RoomVideoStateUpdated", {
    ...room, videoRevision: 4, playbackVersion: 7, videoProvider: "Local", subtitle: replacement,
  });
  assert.deepEqual(state().room.subtitle, replacement);
  assert.notEqual(state().playerKey, youtubeKey);

  const localKey = state().playerKey;
  hub.emit("RoomVideoStateUpdated", {
    ...room, videoRevision: 5, playbackVersion: 8, videoProvider: "Local", subtitle: replacement,
  });
  assert.deepEqual(state().room.subtitle, replacement);
  assert.notEqual(state().playerKey, localKey);
});

test("room title and mode follow server updates and reconnects", () => {
  hub.emit("RoomJoined", { ...room, title: "First video", isTitleAutomatic: true }, []);
  hub.emit("RoomVideoStateUpdated", {
    id: room.id, playbackVersion: 4, videoRevision: 2, videoProvider: "Local",
    title: "Local video", isTitleAutomatic: true,
  });
  assert.equal(state().room.title, "Local video");
  assert.equal(document.title, "Room: Local video");

  hub.emit("RoomUpdated", { title: "Custom room", isTitleAutomatic: false });
  hub.emit("RoomVideoStateUpdated", {
    id: room.id, playbackVersion: 5, videoRevision: 3, videoProvider: "YouTube",
    title: "Custom room", isTitleAutomatic: false,
  });
  assert.equal(state().room.title, "Custom room");
  assert.equal(state().room.isTitleAutomatic, false);

  const key = state().playerKey;
  hub.emit("RoomUpdated", { title: "YouTube video", isTitleAutomatic: true });
  assert.equal(state().playerKey, key);
  assert.equal(state().room.isTitleAutomatic, true);
  assert.equal(document.title, "Room: YouTube video");

  hub.emit("RoomJoined", {
    ...state().room, title: "Latest video", isTitleAutomatic: true,
  }, []);
  assert.equal(state().room.title, "Latest video");
  assert.equal(document.title, "Room: Latest video");
});

test("vote snapshots do not restart playback and expire with the round", () => {
  const key = state().playerKey;
  const votes = [{ userId: "b", playlistItemId: "two" }];
  hub.emit("RoomJoined", { ...room, communityVoting: true, votingRound: 0, votes }, []);
  assert.deepEqual(state().room.votes, votes);
  hub.emit("PlaylistVotesUpdated", { id: room.id, votingRound: 0, votes: [] });
  assert.deepEqual(state().room.votes, []);
  hub.emit("PlaylistVotesUpdated", { id: room.id, votingRound: 0, votes });
  assert.deepEqual(state().room.votes, votes);
  assert.equal(state().playerKey, key);
  hub.emit("RoomVideoStateUpdated", {
    ...room, playbackVersion: 4, videoRevision: 2, votingRound: 1, votes: [],
  });
  hub.emit("PlaylistVotesUpdated", { id: room.id, votingRound: 0, votes });
  assert.deepEqual(state().room.votes, []);
  hub.emit("PlaylistVotesUpdated", { id: room.id, votingRound: 1, votes });
  hub.emit("RoomUpdated", { communityVoting: false, votingRound: 2 });
  assert.deepEqual(state().room.votes, []);
  assert.equal(state().room.communityVoting, false);
  hub.emit("RoomJoined", { ...room, communityVoting: true, votingRound: 3, votes }, []);
  assert.deepEqual(state().room.votes, votes);
});
