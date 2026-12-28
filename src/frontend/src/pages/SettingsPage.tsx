import FormContainer from "../components/forms/FormContainer";
import { useEffect, useState } from "react";
import VideoSelection from "../components/forms/VideoSelection";
import { getVotingSettings, updateVoting, type RoomVotingSettings } from "../services/roomService";
import { generateProblemDetailsErrorToast } from "../utils/toastGenerator";

export default function SettingsPage() {
  const [rooms, setRooms] = useState<RoomVotingSettings[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getVotingSettings().then(result => {
      setRooms(result);
      setStatus("ready");
    }).catch(() => setStatus("error"));
  }, []);

  async function save(id: string, enabled: boolean) {
    setSaving(true);
    try {
      await updateVoting(id, enabled);
      setRooms(current => current.map(room =>
        room.id === id ? { ...room, communityVoting: enabled } : room));
    } catch (error) {
      generateProblemDetailsErrorToast(error, "Could not update this room.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormContainer>
      <div className="flex flex-col mx-auto">
        <h2 className="text-3xl text-center">Settings</h2>

        <div className="flex items-center gap-2">
          <input type="checkbox" />
          <p>Contenido NSFW</p>
        </div>
      </div>
      <h3 className="font-semibold">Rooms you lead</h3>
      {status === "loading" && <p>Loading rooms…</p>}
      {status === "error" && <p role="alert">Could not load your rooms.</p>}
      {status === "ready" && !rooms.length && <p>No rooms to manage.</p>}
      {rooms.map(room => (
        <section key={room.id} className="space-y-2 rounded-lg bg-neutral-800 p-3">
          <h4 className="break-words">{room.title}</h4>
          <VideoSelection enabled={room.communityVoting} disabled={saving}
            onChange={enabled => save(room.id, enabled)} />
        </section>
      ))}
    </FormContainer>
  );
}
