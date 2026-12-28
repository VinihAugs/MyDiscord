export type RemoteMedia = {
  voice?: MediaStream;
  screen?: MediaStream;
  camera?: MediaStream;
};
/** Stream IDs travel with SDP so webcam video and screen audio stay separate. */
export function routeRemoteMedia(
  streams: Map<string, MediaStream>,
  screenId: string | null,
  cameraId: string | null,
  previous: RemoteMedia = {},
): RemoteMedia {
  const result: RemoteMedia = {};
  for (const [id, stream] of streams) {
    const tracks = stream.getTracks().filter((t) => t.readyState === "live");
    if (!tracks.length) continue;
    const kind =
      id === screenId
        ? "screen"
        : id === cameraId
          ? "camera"
          : tracks.some((t) => t.kind === "video")
            ? "camera"
            : "voice";
    const existing = previous[kind],
      before = existing?.getTracks();
    result[kind] =
      before &&
      before.length === tracks.length &&
      tracks.every((track) => before.includes(track))
        ? existing
        : new MediaStream(tracks);
  }
  return result;
}
