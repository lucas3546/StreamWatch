import { useRef, useState } from "react";
import { VideoUpload } from "../upload/VideoUpload";
import {
  generatePresigned,
  setUploaded,
  uploadSubtitle,
} from "../../services/storageService";
import type { SubtitleSelection } from "../../utils/subtitleFile";
import axios from "axios";
import Icon from "../icon/Icon";
import { CgSpinnerTwo } from "react-icons/cg";
import type { ProblemDetails } from "../types/ProblemDetails";
import BaseModal from "./BaseModal";
import { FieldErrorList } from "../errors/FieldErrorList";

interface UploadVideoModalProps {
  onUploaded?: () => void; // callback opcional
  openButtonClassname: string;
  openButtonContent: React.ReactNode;
}

export default function UploadVideoModal({
  onUploaded,
  openButtonClassname,
  openButtonContent,
}: UploadVideoModalProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [fieldErrors, setFieldErrors] = useState<Record<
    string,
    string[]
  > | null>(null);
  const [generalError, setGeneralError] = useState<string | null>();
  // Undefined means disabled. Null means the picker is waiting for a file.
  const [subtitle, setSubtitle] = useState<SubtitleSelection | null>();
  const [finalizedId, setFinalizedId] = useState<string>();
  const uploading = useRef(false);
  const clearErrors = () => {
    setFieldErrors(null);
    setGeneralError(null);
  };

  const handleFileSelect = (file: File | null) => {
    setSelectedVideo(file);
    clearErrors();
  };

  const handleOpenChange: typeof setIsOpen = (open) => {
    if (uploading.current) return;
    if (!open && finalizedId) onUploaded?.();
    setFinalizedId(undefined);
    setSubtitle(undefined);
    setIsOpen(open);
    setSelectedVideo(null);
    clearErrors();
  };

  const handleUpload = async () => {
    if (!selectedVideo || subtitle === null || uploading.current) return;

    uploading.current = true;
    setIsLoading(true);
    setUploadProgress(0);
    clearErrors();

    let failureMessage = "Could not prepare the upload. Please try again.";
    try {
      let mediaId = finalizedId;
      if (!mediaId) {
        const upload = await generatePresigned({
          fileName: selectedVideo.name,
          size: selectedVideo.size,
        });
        if (!upload?.url || !upload.mediaId || upload.httpVerb !== "PUT") {
          throw new Error("Invalid upload response");
        }

        failureMessage = "Could not upload the video to storage. Please try again.";
        await axios.put(upload.url, selectedVideo, {
          headers: upload.headers,
          onUploadProgress: ({ loaded, total }) => {
            setUploadProgress(Math.min(100, Math.round((loaded / (total || selectedVideo.size)) * 100)));
          },
        });

        setUploadProgress(100);
        failureMessage = "The file reached storage, but the upload could not be finalized.";
        await setUploaded({ mediaId: upload.mediaId });
        mediaId = upload.mediaId;
        setFinalizedId(mediaId);
      }
      if (subtitle) {
        failureMessage = "Please try attaching the file again.";
        await uploadSubtitle(mediaId, subtitle);
      }
    } catch (error) {
      const problem = error as ProblemDetails | undefined;
      if (problem?.errors && Object.keys(problem.errors).length > 0) {
        setFieldErrors(problem.errors);
      } else {
        setGeneralError(problem?.detail || failureMessage);
      }
      return;
    } finally {
      uploading.current = false;
      setIsLoading(false);
    }

    setSelectedVideo(null);
    setFinalizedId(undefined);
    setSubtitle(undefined);
    setIsOpen(false);
    onUploaded?.();
  };

  const footerButtons = (
    <>
      {isLoading ? (
        <button
          onClick={handleUpload}
          disabled
          className="flex flex-row items-center gap-1 bg-gray-700 hover:bg-gray-500 cursor-pointer py-2 px-3 rounded-2xl"
        >
          <div className="animate-spin">
            <Icon icon={CgSpinnerTwo}></Icon>
          </div>
          Uploading
        </button>
      ) : (
        <button
          type="button"
          onClick={handleUpload}
          disabled={!selectedVideo || subtitle === null}
          className="primary-action"
        >
          {finalizedId ? "Retry subtitles" : "Upload"}
        </button>
      )}
    </>
  );

  return (
    <BaseModal
      title="Upload Video"
      blurBackground={true}
      openButtonClassname={openButtonClassname}
      openButtonContent={openButtonContent}
      footerButtons={footerButtons}
      setIsOpen={handleOpenChange}
      isOpen={isOpen}
    >
      <>
        <h2 className="text-xl">
          Upload video to show in your rooms
        </h2>
        <VideoUpload onFileSelect={handleFileSelect} disabled={isLoading} finalized={!!finalizedId}
          subtitle={subtitle} onSubtitle={value => { setSubtitle(value); clearErrors(); }} />
        {finalizedId && !isLoading && (
          <div role="status" className="text-sm">
            Your video was uploaded, but the subtitle file could not be attached.
            <button type="button" className="block mx-auto underline" onClick={() => handleOpenChange(false)}>
              Finish without subtitles
            </button>
          </div>
        )}
        {isLoading && (
          <div className="w-full bg-neutral-700 rounded-full h-3 mt-2">
            <div
              className="bg-blue-600 h-3 rounded-full transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        )}

        {isLoading && (
          <p className="text-sm mt-1 text-neutral-300">
            {finalizedId ? "Uploading subtitles…" : uploadProgress < 100
              ? `Uploading... ${uploadProgress}%`
              : "Finalizing upload..."}
          </p>
        )}
        <FieldErrorList errors={fieldErrors}></FieldErrorList>
        {generalError && (
          <p role="alert" className="mb-2 text-center text-sm text-red-400">{generalError}</p>
        )}
      </>
    </BaseModal>
  );
}
