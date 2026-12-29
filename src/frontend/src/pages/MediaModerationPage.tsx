import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useUser } from "../contexts/UserContext";
import { getLatestMedia, type LatestMediaResponse } from "../services/storageService";
import formatBytes from "../utils/byteFormatter";

const pageSize = 24;
const buttonClass = "rounded bg-neutral-700 px-3 py-2 hover:bg-neutral-600 disabled:opacity-50";

export default function MediaModerationPage() {
  const { user, loading } = useUser();

  if (loading) return <p className="p-5" role="status">Loading…</p>;
  if (user?.role !== "Admin" && user?.role !== "Mod") {
    return <p className="p-5">Media review requires moderator access.</p>;
  }

  return <MediaReviewGrid key={user.nameid} />;
}

function MediaReviewGrid() {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<LatestMediaResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getLatestMedia(page * pageSize, pageSize, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [page, revision]);

  function changePage(nextPage: number) {
    setData(null);
    setFailed(false);
    setPage(nextPage);
  }

  return (
    <section className="space-y-4 p-5">
      <h1 className="text-2xl sm:text-3xl">Media review</h1>
      {failed ? (
        <div className="space-y-2">
          <p role="alert">Could not load uploads.</p>
          <button className={buttonClass} onClick={() => {
            setFailed(false);
            setRevision((value) => value + 1);
          }}>Retry</button>
        </div>
      ) : !data ? (
        <p role="status">Loading uploads…</p>
      ) : data.items.length === 0 ? (
        <p>No uploads on this page.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
          {data.items.map(({ media, fileName, contentType, createdAt, uploaderId, uploaderName }) => (
            <article key={media.mediaId} className="overflow-hidden rounded-lg border border-neutral-700 bg-neutral-800">
              <a href={media.fileUrl} target="_blank" rel="noreferrer"
                aria-label={`Open ${fileName} in a new tab`}
                className="flex aspect-video items-center justify-center bg-neutral-900">
                {media.thumbnailUrl ? (
                  <img src={media.thumbnailUrl} alt="" loading="lazy"
                    className="h-full w-full object-contain" />
                ) : "Open media"}
              </a>
              <div className="space-y-1 p-3 text-sm">
                <h2 className="break-all font-semibold">{fileName}</h2>
                <Link className="break-all underline" to={`/profile/${encodeURIComponent(uploaderId)}`}>
                  {uploaderName || uploaderId}
                </Link>
                <p className="text-neutral-300">{contentType} · {formatBytes(media.size)}</p>
                <p className="text-neutral-300">
                  Added <time dateTime={createdAt}>{new Date(createdAt).toLocaleString()}</time>
                </p>
                {media.expiresAt && (
                  <p className="text-neutral-300">
                    Expires <time dateTime={media.expiresAt}>{new Date(media.expiresAt).toLocaleString()}</time>
                  </p>
                )}
                {media.subtitle && <p className="break-all text-neutral-300">Subtitle · {media.subtitle.fileName}</p>}
              </div>
            </article>
          ))}
        </div>
      )}
      <nav aria-label="Media pages" className="flex items-center gap-3 text-sm">
        <button className={buttonClass} disabled={page === 0}
          onClick={() => changePage(page - 1)}>Previous</button>
        <span>Page {page + 1}</span>
        <button className={buttonClass} disabled={!data?.hasMore}
          onClick={() => changePage(page + 1)}>Next</button>
      </nav>
    </section>
  );
}
