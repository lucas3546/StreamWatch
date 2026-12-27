import { useEffect, useState } from "react";
import VideoItemCard from "../components/cards/VideoItemCard";
import { DateTime } from "luxon";
import { getOverview, type StorageOverviewResponse } from "../services/storageService";
import UploadVideoModal from "../components/modals/UploadVideoModal";
import { IoMdCloudUpload } from "react-icons/io";
import Icon from "../components/icon/Icon";
import formatBytes from "../utils/byteFormatter";

export default function StoragePage() {
  const [videos, setVideos] = useState<StorageOverviewResponse | null>(null);

  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const fetchData = async () => {
      const items = await getOverview();
      setVideos(items);
    };

    fetchData();
  }, [revision]);

  const onUploadedVideo = () => {
    setRevision(value => value + 1);
  };

  return (
    <>
      <div className="flex-col">
        <h2 className="text-2xl sm:text-3xl px-5 pt-5">Storage</h2>
        <p className="text-sm text-neutral-400 px-5 py-3">
          This is your temporal storage, you can upload videos up to 2gb, and
          will be deleted in 24 hours
        </p>
        <div className="flex gap-1 items-center">
          <UploadVideoModal
            openButtonClassname="bg-neutral-700 hover:bg-neutral-500 m-2 p-2 rounded-sm cursor-pointer"
            openButtonContent={
              <span className="flex flex-row items-center gap-1">
                <Icon icon={IoMdCloudUpload}></Icon>Upload video
              </span>
            }
            onUploaded={onUploadedVideo}
          ></UploadVideoModal>
          <p className="inline-block bg-neutral-800/80 text-neutral-300 px-3 py-1.5 rounded-md text-sm shadow-sm border border-neutral-700">
            {videos
              ? `${formatBytes(videos.storageUse)} / ${formatBytes(videos.limitUsagePerUser)}`
              : "…"}
          </p>
        </div>
      </div>

      <div className="grid gap-4 p-5 grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
        {videos?.medias.map((x) => (
          <VideoItemCard
            subtitle={x.subtitle}
            onSubtitleChanged={onUploadedVideo}
            id={x.mediaId}
            key={x.mediaId}
            fileUrl={x.fileUrl}
            thumbnailUrl={x.thumbnailUrl}
            provider={x.mediaProvider}
            size={x.size}
            expirestAt={DateTime.fromISO(x.expiresAt).toUTC()}
          ></VideoItemCard>
        ))}
      </div>
    </>
  );
}
