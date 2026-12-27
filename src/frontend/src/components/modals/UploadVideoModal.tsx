import { useRef, useState } from "react";
import { VideoUpload } from "../upload/VideoUpload";
import {
  generatePresigned,
  setUploaded,
} from "../../services/storageService";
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
    setIsOpen(open);
    setSelectedVideo(null);
    clearErrors();
  };

  const handleUpload = async () => {
    if (!selectedVideo || uploading.current) return;

    uploading.current = true;
    setIsLoading(true);
    setUploadProgress(0);
    clearErrors();

    let failureMessage = "Could not prepare the upload. Please try again.";
    try {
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
          disabled={!selectedVideo}
          className="primary-action"
        >
          Upload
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
        <VideoUpload onFileSelect={handleFileSelect} disabled={isLoading} />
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
            {uploadProgress < 100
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
