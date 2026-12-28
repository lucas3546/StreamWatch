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
const { saveCategory, deleteCategory } = await vite.ssrLoadModule("/src/services/categoryService.ts");
const { useCategoryStore } = await vite.ssrLoadModule("/src/stores/categoryStore.ts");
const { createRoomSchema } = await vite.ssrLoadModule("/src/components/schemas/createRoomSchema.tsx");
const { updateRoomSchema } = await vite.ssrLoadModule("/src/components/schemas/updateRoomSchema.tsx");

test("room forms accept new category IDs and reject empty selections", () => {
  const room = { id: "room", isPublic: true, provider: "local", mediaId: "video", videoUrl: null };
  for (const schema of [createRoomSchema, updateRoomSchema]) {
    assert.equal(schema.safeParse({ ...room, category: "new-category-id" }).success, true);
    assert.equal(schema.safeParse({ ...room, category: "" }).success, false);
  }
});

test("category CRUD uses stable IDs and a delayed fetch cannot undo a live update", async () => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null } });
  const adapter = api.defaults.adapter;
  const requests = [];
  const { load, replace } = useCategoryStore.getState();
  const added = [{ id: "abc", name: "Live shows" }];
  const renamed = [{ id: "abc", name: "Theatre" }];
  api.defaults.adapter = async config => {
    requests.push([config.method, config.url, config.data && JSON.parse(config.data)]);
    const data = config.method === "post" ? added : config.method === "put" ? renamed : [];
    return { config, data, headers: {}, status: 200, statusText: "OK" };
  };
  try {
    const pending = load();
    replace(added);
    await pending;
    assert.deepEqual(useCategoryStore.getState().categories, added);
    assert.deepEqual(await saveCategory("Live shows"), added);
    assert.deepEqual(await saveCategory("Theatre", "abc"), renamed);
    assert.deepEqual(await deleteCategory("abc"), []);
    assert.deepEqual(requests, [
      ["get", "/categories", undefined],
      ["post", "/categories", { name: "Live shows" }],
      ["put", "/categories/abc", { name: "Theatre" }],
      ["delete", "/categories/abc", undefined],
    ]);
  } finally {
    api.defaults.adapter = adapter;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  }
});

test("visibility persists explicit choices and applies defaults to new categories", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const storage = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  });

  try {
    const { useCategoryVisibilityStore: store, isCategoryVisible } =
      await vite.ssrLoadModule("/src/stores/categoryVisibilityStore.ts");
    const regular = { id: "dynamic-id", isNsfw: false };
    const restricted = { id: "another-id", isNsfw: true };
    const preferences = () => store.getState().preferences;
    assert.equal(isCategoryVisible(regular, preferences()), true);
    assert.equal(isCategoryVisible(restricted, preferences()), false);
    store.getState().setVisible(regular.id, false);
    store.getState().setVisible(restricted.id, true);
    const saved = JSON.parse(storage.get("streamwatch-category-visibility")).state.preferences;
    assert.deepEqual(saved, { [regular.id]: false, [restricted.id]: true });
    store.setState({ preferences: {} });
    storage.set("streamwatch-category-visibility", JSON.stringify({ state: { preferences: saved }, version: 0 }));
    await store.persist.rehydrate();
    assert.equal(isCategoryVisible(regular, preferences()), false);
    assert.equal(isCategoryVisible(restricted, preferences()), true);
    assert.equal(isCategoryVisible({ ...regular, id: "new" }, preferences()), true);
    assert.equal(isCategoryVisible({ ...restricted, id: "new-nsfw" }, preferences()), false);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
});
