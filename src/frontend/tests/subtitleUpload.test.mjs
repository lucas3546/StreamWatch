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
const { uploadSubtitle, removeSubtitle } = await vite.ssrLoadModule("/src/services/storageService.ts");

test("subtitle retry and removal use only the finalized video GUID", async () => {
  const id = "922fdc60-1f66-480f-863c-43fd349b655c";
  const selection = { file: new File(["WEBVTT"], "sample.vtt"), language: "en", label: "English" };
  const requests = [];
  api.post = async (url, data) => {
    requests.push(url);
    assert.equal(data.get("file").name, "sample.vtt");
    assert.equal(data.get("language"), "en");
    assert.equal(data.get("label"), "English");
    if (requests.length === 1) throw new Error("lost connection");
    return { data: { format: "vtt" } };
  };
  api.delete = async url => requests.push(url);
  await assert.rejects(uploadSubtitle(id, selection));
  assert.equal((await uploadSubtitle(id, selection)).format, "vtt");
  await removeSubtitle(id);
  assert.deepEqual(requests, [
    "/accountstorage/upload-subtitle/" + id,
    "/accountstorage/upload-subtitle/" + id,
    "/accountstorage/remove-subtitle/" + id,
  ]);
});
