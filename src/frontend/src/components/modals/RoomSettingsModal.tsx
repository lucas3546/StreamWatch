import VideoSelection from "../forms/VideoSelection";
import BaseModal from "./BaseModal";
import Icon from "../icon/Icon";
import { CiSettings } from "react-icons/ci";
import { useEffect, useState } from "react";
import { CgSpinnerTwo } from "react-icons/cg";
import { FaSave } from "react-icons/fa";
import { updateRoom, type UpdateRoomRequest } from "../../services/roomService";
import { useRoomStore } from "../../stores/roomStore";
import { categories } from "../types/CategoryType";
import { updateRoomSchema } from "../schemas/updateRoomSchema";
import { FieldError } from "../errors/FieldError";
import { mapZodErrors } from "../../utils/zodExtensions";
import type { ProblemDetails } from "../types/ProblemDetails";
import { generateSuccessToast } from "../../utils/toastGenerator";

export default function RoomSettingsModal() {
  const room = useRoomStore((state) => state.room);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [communityVoting, setCommunityVoting] = useState(false);
  const [category, setCategory] = useState("Movies");
  const [isPublic, setIsPublic] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<
    string,
    string[]
  > | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const customTitle = room?.isTitleAutomatic ? "" : room?.title ?? "";
  const roomCategory = room?.category ?? "Movies";
  const roomIsPublic = room?.isPublic ?? true;

  useEffect(() => {
    if (!isOpen) return;
    setTitle(customTitle);
    setCategory(roomCategory);
    setIsPublic(roomIsPublic);
    setCommunityVoting(room?.communityVoting ?? false);
  }, [isOpen, customTitle, roomCategory, roomIsPublic, room?.communityVoting]);

  const handleSave = async () => {
    if (!room?.id) return;
    const id = room.id;
    setIsLoading(true);
    setGeneralError(null);
    setFieldErrors(null);

    const result = updateRoomSchema.safeParse({
      id,
      title: title.trim() || null,
      category,
      isPublic,
    });

    if (!result.success) {
      setFieldErrors(mapZodErrors(result.error));
      setIsLoading(false);
      return;
    }

    try {
      const request: UpdateRoomRequest = {
        id: room.id,
        title: result.data.title,
        category,
        isPublic,
        communityVoting,
      };

      await updateRoom(request);
      generateSuccessToast("Successful modification!");
      setIsOpen(false);
    } catch (err) {
      console.error("An error has occurred:", err);
      const problem = err as ProblemDetails;
      if (problem.errors) {
        setFieldErrors(null);
        setFieldErrors(problem.errors);
        return;
      }

      if (problem.detail) {
        setGeneralError(problem.detail);
        return;
      }
    } finally {
      setIsLoading(false);
    }
  };

  const openButtonContent = (
    <>
      <Icon icon={CiSettings} />
      Settings
    </>
  );

  const footerButtons = (
    <>
      {isLoading ? (
        <button
          disabled
          className="bg-neutral-700 text-white py-2 px-3 rounded-2xl transition-colors cursor-pointer"
        >
          <div className="animate-spin">
            <Icon icon={CgSpinnerTwo} />
          </div>
        </button>
      ) : (
        <button
          onClick={handleSave}
          className="bg-neutral-600 text-white py-2 px-3 rounded-2xl flex items-center gap-1 hover:bg-neutral-500 transition-colors cursor-pointer"
        >
          <FaSave size={18} />
          Save
        </button>
      )}
    </>
  );

  return (
    <BaseModal
      blurBackground={true}
      title="Room Settings"
      openButtonClassname="bg-neutral-700 text-sm py-1 px-3 rounded-2xl flex items-center cursor-pointer hover:bg-neutral-600 transition-colors"
      openButtonContent={openButtonContent}
      footerButtons={footerButtons}
      isOpen={isOpen}
      setIsOpen={setIsOpen}
    >
      <div className="w-full flex flex-col text-left gap-3">
        <label htmlFor="custom-room-title" className="text-gray-300 text-sm">
          Room title ({room?.isTitleAutomatic ? "Automatic" : "Custom"})
        </label>
        <input
          id="custom-room-title"
          placeholder="Use the current video title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="bg-neutral-800 text-gray-200 hover:text-white rounded-lg px-2 py-1 transition-colors outline-none focus:ring-1 focus:ring-accent/50 focus:border-accent"
        />
        <p className="text-gray-400 text-sm">Leave blank to follow the current video title.</p>
        <FieldError errors={fieldErrors} name="title" />

        <label className="text-gray-300 text-sm">Category:</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="bg-neutral-800 text-gray-200 hover:text-white rounded-lg px-2 py-1 transition-colors outline-none focus:ring-1 focus:ring-accent/50 focus:border-accent"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <FieldError errors={fieldErrors} name="category" />
        <VideoSelection enabled={communityVoting} onChange={setCommunityVoting} disabled={isLoading} />

        <div className="flex flex-row gap-4 justify-center mt-2">
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name="privacy"
              value="public"
              checked={isPublic === true}
              onChange={() => setIsPublic(true)}
            />
            Public
          </label>

          <label className="flex items-center gap-1">
            <input
              type="radio"
              name="privacy"
              value="private"
              checked={isPublic === false}
              onChange={() => setIsPublic(false)}
            />
            Private
          </label>
          <FieldError errors={fieldErrors} name="isPublic" />
        </div>
      </div>
      {generalError && <p role="alert" className="text-sm text-red-400">{generalError}</p>}
    </BaseModal>
  );
}
