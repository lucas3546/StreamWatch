import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { MediaErrorDetail, MediaPlayerInstance } from "@vidstack/react";
import { useSignalR } from "./useSignalR";
import { useRoomStore } from "../stores/roomStore";
import { roomRealtimeService } from "../services/roomRealtimeService";
import type { PlaybackState } from "../components/types/RoomState";

const driftTolerance = 0.75;
const youtubeRecoveryTimeouts = [15000, 30000];

type YouTubeRecovery = {
  key: string;
  attempt: number;
  phase: "loading" | "starting" | "restoring";
  phaseStartedAt: number;
  position: number;
  paused: boolean;
  seekConfirmed: boolean;
};

export function playbackTime(state: PlaybackState, now: number) {
  const elapsed = state.isPaused || !state.lastLeaderUpdateTime
    ? 0
    : Math.max(0, now - state.lastLeaderUpdateTime) / 1000;
  return state.currentVideoTime + elapsed;
}

export function useVideoSync(playerRef: RefObject<MediaPlayerInstance | null>) {
  const { connection } = useSignalR();
  const joined = useRoomStore((state) => state.joined);
  const playerKey = useRoomStore((state) => state.playerKey);
  const ready = useRef<MediaPlayerInstance | null>(null);
  // Keep the requested position across player remounts, but never across sources.
  const resume = useRef<{ source: string; position: number; paused: boolean } | null>(null);
  const source = playerKey.split(":retry")[0];
  const awaitingLeader = useRef(false);
  const failed = useRef<MediaPlayerInstance | null>(null);
  const youtubeRecovery = useRef<YouTubeRecovery | null>(null);
  const [retryAvailableKey, setRetryAvailableKey] = useState<string>();
  const getYouTubeRecovery = useCallback(() => {
    const recovery = youtubeRecovery.current;
    return recovery?.key === playerKey ? recovery : null;
  }, [playerKey]);

  const setPlaybackPaused = useCallback((player: MediaPlayerInstance, paused: boolean) => {
    const action = paused ? player.pause() : player.play();
    void action.catch((error) => {
      if (player !== playerRef.current) return;
      console.warn("Playback failed", error);
      useRoomStore.getState().setLiveButton("sync");
    });
  }, [playerRef]);

  const applyPlayback = useCallback((force = false) => {
    const { room, joined, clockOffset, setLiveButton, isLeader } = useRoomStore.getState();
    const player = playerRef.current;
    if (!joined || !room || !player || ready.current !== player || getYouTubeRecovery()) return;
    if (player.state.waiting || player.state.seeking || player.state.error || failed.current === player) {
      setLiveButton("sync");
      return;
    }

    const saved = isLeader && resume.current?.source === source ? resume.current : null;
    const position = saved?.position ?? playbackTime(room, Date.now() + clockOffset);
    const paused = saved?.paused ?? room.isPaused;
    const target = player.duration > 0 ? Math.min(position, player.duration) : position;
    const threshold = force || paused ? 0.1 : driftTolerance;
    const seek = Math.abs(player.currentTime - target) > threshold;
    const toggle = player.paused !== paused;
    setLiveButton(seek || toggle || (!isLeader && awaitingLeader.current) ? "sync" : "live");
    if (seek) player.currentTime = target;
    if (toggle) setPlaybackPaused(player, paused);
  }, [getYouTubeRecovery, playerRef, setPlaybackPaused, source]);

  const publish = useCallback(async () => {
    const { room, clockOffset, joined, isLeader, playerKey: activeKey } = useRoomStore.getState();
    const player = playerRef.current;
    if (!connection || !joined || !isLeader || !room || activeKey !== playerKey ||
        !player || player !== ready.current) return;

    const saved = resume.current?.source === source ? resume.current : null;
    const restart = getYouTubeRecovery();
    const recovering = restart || player.state.waiting || player.state.seeking || failed.current === player ||
      (saved && Math.abs(player.currentTime - saved.position) > driftTolerance);
    try {
      await connection.invoke("UpdateVideoState", {
        roomId: room.id,
        playlistItemId: room.playlistItemId ?? null,
        videoRevision: room.videoRevision,
        currentTimestamp: restart?.position ?? (recovering && saved ? saved.position : player.currentTime),
        sentAt: Math.round(Date.now() + clockOffset),
        isPaused: Boolean(recovering || player.paused || player.state.ended),
      });
    } catch (error) {
      console.warn("Unable to publish playback", error);
    }
  }, [connection, getYouTubeRecovery, playerKey, playerRef, source]);

  useEffect(() => {
    const player = playerRef.current;
    if (!connection || !joined || !player) return;
    const service = roomRealtimeService(connection);
    const refresh = (roomId: string) => {
      if (useRoomStore.getState().room?.id === roomId) void publish();
    };
    connection.on("RefreshVideoState", refresh);

    // Vidstack may emit "seeked" only after the destination has buffered.
    const rememberSeek = (event: Event) => {
      const position = (event as CustomEvent<number>).detail;
      if (!useRoomStore.getState().isLeader || !Number.isFinite(position)) return;
      resume.current = { source, position, paused: player.paused };
      const restart = getYouTubeRecovery();
      if (restart) {
        restart.position = position;
        restart.seekConfirmed = false;
      }
    };
    const element = player.el;
    element?.addEventListener("media-seek-request", rememberSeek, true);

    let lastUpdate = Date.now();
    const unsubscribe = useRoomStore.subscribe((state, previous) => {
      if (!state.joined || state.playerKey !== playerKey) return;
      if (state.isLeader !== previous.isLeader) resume.current = null;
      if (state.isLeader) {
        if (!previous.isLeader) {
          if (previous.liveButtonAlive === "sync") applyPlayback(true);
          void publish();
        }
      } else if (state.room?.playbackVersion !== previous.room?.playbackVersion) {
        lastUpdate = Date.now();
        awaitingLeader.current = false;
        applyPlayback(state.liveButtonAlive === "sync");
      }
    });

    let stalledSince = 0;
    let requesting = false;
    let lastRequest = Date.now();
    const recovery = setInterval(() => {
      const state = useRoomStore.getState();
      if (!state.joined || !state.room || state.playerKey !== playerKey || player !== playerRef.current) return;
      const now = Date.now();
      const restart = getYouTubeRecovery();
      if (restart) {
        if (restart.phase === "restoring" && restart.seekConfirmed &&
            !player.state.waiting && !player.state.seeking && !player.state.error &&
            player.paused === restart.paused) {
          youtubeRecovery.current = null;
          setRetryAvailableKey(undefined);
          resume.current = null;
          stalledSince = 0;
          if (state.isLeader) {
            state.setLiveButton("live");
            void publish();
          } else {
            applyPlayback(true);
          }
        } else if (now - restart.phaseStartedAt >= youtubeRecoveryTimeouts[restart.attempt - 1]) {
          if (restart.attempt < youtubeRecoveryTimeouts.length) {
            const key = source + ":retry:" + now;
            youtubeRecovery.current = {
              ...restart,
              key,
              attempt: restart.attempt + 1,
              phase: "loading",
              phaseStartedAt: now,
              seekConfirmed: false,
            };
            state.setPlayerKey(key);
          } else {
            setRetryAvailableKey(playerKey);
          }
        }
        return;
      }

      const loading = ready.current !== player;
      const broken = failed.current === player || !!player.state.error;
      const stalled = broken || loading || player.state.waiting || player.state.seeking;
      if (stalled) {
        state.setLiveButton("sync");
        stalledSince ||= now;
        if (now - stalledSince >= (loading && !broken ? 15000 : 4000)) {
          if (state.isLeader && resume.current?.source !== source && !loading) {
            resume.current = { source, position: player.currentTime, paused: player.paused };
          }
          const key = source + ":retry:" + now;
          if (state.room.videoProvider === "YouTube") {
            const saved = state.isLeader && resume.current?.source === source ? resume.current : null;
            youtubeRecovery.current = {
              key,
              attempt: 1,
              phase: "loading",
              phaseStartedAt: now,
              position: saved?.position ?? playbackTime(state.room, now + state.clockOffset),
              paused: saved?.paused ?? state.room.isPaused,
              seekConfirmed: false,
            };
          }
          state.setPlayerKey(key);
          return;
        }
      } else {
        stalledSince = 0;
      }

      if (state.isLeader) {
        if (!stalled && resume.current?.source === source) {
          if (Math.abs(player.currentTime - resume.current.position) > driftTolerance ||
              player.paused !== resume.current.paused) {
            applyPlayback(true);
          } else {
            resume.current = null;
          }
        }
        return;
      }

      if (now - lastUpdate > 16000) {
        awaitingLeader.current = true;
        state.setLiveButton("sync");
      } else if (state.liveButtonAlive !== "sync" && !stalled) {
        return;
      }
      if (!stalled && !awaitingLeader.current) applyPlayback();
      if (useRoomStore.getState().liveButtonAlive === "live") return;
      if (requesting || now - lastRequest < 3000) return;
      awaitingLeader.current = true;
      requesting = true;
      lastRequest = now;
      void service.requestTimestampToOwner(state.room.id)
        .catch((error) => console.warn("Leader refresh failed", error))
        .finally(() => { requesting = false; });
    }, 1000);

    // Keep the clock estimate independent of the time needed to load a room.
    let active = true;
    const clock = setInterval(async () => {
      try {
        const clockOffset = await service.clockOffset();
        if (active) useRoomStore.setState({ clockOffset });
      } catch (error) {
        console.warn("Clock sync failed", error);
      }
    }, 60000);
    const heartbeat = setInterval(() => {
      if (useRoomStore.getState().isLeader) void publish();
    }, 8000);

    return () => {
      active = false;
      unsubscribe();
      element?.removeEventListener("media-seek-request", rememberSeek, true);
      clearInterval(recovery);
      connection.off("RefreshVideoState", refresh);
      clearInterval(clock);
      clearInterval(heartbeat);
    };
  }, [connection, joined, playerKey, applyPlayback, getYouTubeRecovery, publish, playerRef, source]);

  function restoreYouTubePosition(player: MediaPlayerInstance, restart: YouTubeRecovery) {
    restart.phase = "restoring";
    restart.phaseStartedAt = Date.now();
    if (player.duration > 0) restart.position = Math.min(restart.position, player.duration);
    restart.seekConfirmed = Math.abs(player.currentTime - restart.position) <= 0.1;
    if (!restart.seekConfirmed) player.currentTime = restart.position;
    else if (restart.paused && !player.paused) setPlaybackPaused(player, true);
  }

  function onCanPlay() {
    const player = playerRef.current;
    const state = useRoomStore.getState();
    if (!player || state.playerKey !== playerKey) return;
    if (ready.current !== player) {
      ready.current = player;
      failed.current = null;
      awaitingLeader.current = !state.isLeader;
      const restart = getYouTubeRecovery();
      if (restart) {
        if (restart.paused && Math.abs(player.currentTime - restart.position) <= 0.1) {
          restoreYouTubePosition(player, restart);
        } else {
          restart.phase = "starting";
          restart.phaseStartedAt = Date.now();
          // A cued YouTube iframe can buffer before it is ready to honor a seek.
          setPlaybackPaused(player, false);
        }
        return;
      }
      applyPlayback(true);
      if (state.isLeader) void publish();
      else if (connection && state.room) {
        void roomRealtimeService(connection).requestTimestampToOwner(state.room.id)
          .catch((error) => {
            if (player === playerRef.current) state.setLiveButton("sync");
            console.warn("Leader refresh failed", error);
          });
      }
    } else if (state.isLeader) {
      void publish();
    } else {
      applyPlayback();
    }
  }

  function onPlaying() {
    const player = playerRef.current;
    if (!player || player !== ready.current || useRoomStore.getState().playerKey !== playerKey) return;
    const restart = getYouTubeRecovery();
    if (restart?.phase === "starting") restoreYouTubePosition(player, restart);
  }

  function onSeeked(position: number) {
    const state = useRoomStore.getState();
    const player = playerRef.current;
    if (!player || playerKey !== state.playerKey || player !== ready.current) return;
    const restart = getYouTubeRecovery();
    if (restart) {
      if (restart.phase === "restoring" && !restart.seekConfirmed &&
          Math.abs(position - restart.position) <= driftTolerance) {
        restart.seekConfirmed = true;
        if (restart.paused && !player.paused) setPlaybackPaused(player, true);
      }
      return;
    }
    if (state.isLeader) {
      const saved = resume.current;
      if (saved && Math.abs(saved.position - position) <= driftTolerance && !player.state.waiting && !player.state.error) {
        resume.current = null;
      }
      void publish();
    } else if (state.room) {
      const expected = playbackTime(state.room, Date.now() + state.clockOffset);
      const settled = !awaitingLeader.current && !player.state.waiting && !player.state.error &&
        player.paused === state.room.isPaused && Math.abs(position - expected) <= driftTolerance;
      state.setLiveButton(settled ? "live" : "sync");
    }
  }

  function onPlaybackChange() {
    const state = useRoomStore.getState();
    const player = playerRef.current;
    if (!player || playerKey !== state.playerKey || player !== ready.current) return;
    if (state.isLeader) void publish();
    else if (!player.state.ended && player.paused !== state.room?.isPaused) {
      awaitingLeader.current = true;
      state.setLiveButton("sync");
    }
  }

  function onWaiting() {
    const state = useRoomStore.getState();
    if (state.playerKey !== playerKey) return;
    state.setLiveButton("sync");
    if (state.isLeader) void publish();
  }

  async function onEnded() {
    const { room, joined, isLeader, playlistItems, playerKey: activeKey } = useRoomStore.getState();
    if (!connection || !joined || !isLeader || !room || playerKey !== activeKey) return;
    const index = playlistItems.findIndex((item) => room.playlistItemId
      ? item.id === room.playlistItemId
      : item.videoUrl === room.videoUrl);
    const next = index >= 0 ? playlistItems[index + 1] : undefined;
    if (!next) return publish();
    try {
      await roomRealtimeService(connection).changeVideoFromPlaylist({
        roomId: room.id,
        playlistItemId: next.id,
      });
    } catch (error) {
      console.error("Unable to advance playlist", error);
    }
  }

  function onError(error: MediaErrorDetail) {
    if (useRoomStore.getState().playerKey !== playerKey) return;
    failed.current = playerRef.current;
    onWaiting();
    console.error("Video playback error", error);
  }

  function retryYouTubePlayback() {
    const restart = getYouTubeRecovery();
    const player = playerRef.current;
    const state = useRoomStore.getState();
    if (!restart || !player || state.playerKey !== playerKey) return;
    setRetryAvailableKey(undefined);
    const now = Date.now();
    if (restart.phase === "starting" && player.state.canPlay && player.paused && !player.state.error) {
      // Retry inside the user's gesture if the browser blocked automatic playback.
      restart.phaseStartedAt = now;
      setPlaybackPaused(player, false);
      return;
    }

    const key = source + ":retry:" + now;
    youtubeRecovery.current = {
      ...restart,
      key,
      attempt: 1,
      phase: "loading",
      phaseStartedAt: now,
      seekConfirmed: false,
    };
    state.setPlayerKey(key);
  }

  return {
    onCanPlay, onWaiting, onSeeked, onPlay: onPlaybackChange, onPlaying, onPause: onPlaybackChange, onEnded, onError,
    onRetryPlayback: retryAvailableKey === playerKey ? retryYouTubePlayback : undefined,
  };
}
