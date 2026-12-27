export function getVideoSource(provider: string, videoUrl: string, mediaId: string | null) {
  return {
    provider,
    videoUrl: provider === "youtube" ? videoUrl : null,
    mediaId: provider === "local" ? mediaId : null,
  };
}
