import { LuMessageCircleMore, LuMessageCircleOff } from "react-icons/lu";
import {
  CaptionButton,
  FullscreenButton,
  isTrackCaptionKind,
  MuteButton,
  PIPButton,
  PlayButton,
  Tooltip,
  useMediaState,
  type TooltipPlacement,
} from "@vidstack/react";
import {
  ClosedCaptionsIcon,
  ClosedCaptionsOnIcon,
  FullscreenExitIcon,
  FullscreenIcon,
  MuteIcon,
  PauseIcon,
  PictureInPictureExitIcon,
  PictureInPictureIcon,
  PlayIcon,
  VolumeHighIcon,
  VolumeLowIcon,
} from "@vidstack/react/icons";

export interface MediaButtonProps {
  tooltipPlacement: TooltipPlacement;
}

export const buttonClass =
  "group ring-media-focus relative inline-flex h-10 w-10 cursor-pointer items-center justify-center shrink-0 rounded-full outline-none ring-inset hover:bg-white/10 focus-visible:ring-2 motion-safe:transition-colors";

const pressedButtonClass = "aria-pressed:bg-white/15 aria-pressed:hover:bg-white/25";

export const tooltipClass =
  "animate-out fade-out slide-out-to-bottom-2 data-[visible]:animate-in data-[visible]:fade-in data-[visible]:slide-in-from-bottom-4 z-10 rounded-sm bg-black/90 px-2 py-0.5 text-sm font-medium text-white parent-data-[open]:hidden";

export const buttonsSizeClass = "w-6 h-6";

export function Play({ tooltipPlacement }: MediaButtonProps) {
  const isPaused = useMediaState("paused");

  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <PlayButton className={buttonClass}>
          {isPaused ? (
            <PlayIcon className={buttonsSizeClass} />
          ) : (
            <PauseIcon className={buttonsSizeClass} />
          )}
        </PlayButton>
      </Tooltip.Trigger>
      <Tooltip.Content className={tooltipClass} placement={tooltipPlacement}>
        {isPaused ? "Play" : "Pause"}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}

export function Mute({ tooltipPlacement }: MediaButtonProps) {
  const volume = useMediaState("volume"),
    isMuted = useMediaState("muted");
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <MuteButton className={buttonClass}>
          {isMuted || volume == 0 ? (
            <MuteIcon className={buttonsSizeClass} />
          ) : volume < 0.5 ? (
            <VolumeLowIcon className={buttonsSizeClass} />
          ) : (
            <VolumeHighIcon className={buttonsSizeClass} />
          )}
        </MuteButton>
      </Tooltip.Trigger>
      <Tooltip.Content className={tooltipClass} placement={tooltipPlacement}>
        {isMuted ? "Unmute" : "Mute"}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}

export function Caption({ tooltipPlacement }: MediaButtonProps) {
  const track = useMediaState("textTrack"),
    isOn = track && isTrackCaptionKind(track);
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <CaptionButton className={`${buttonClass} ${pressedButtonClass}`}>
          {isOn ? (
            <ClosedCaptionsOnIcon className={buttonsSizeClass} />
          ) : (
            <ClosedCaptionsIcon className={buttonsSizeClass} />
          )}
        </CaptionButton>
      </Tooltip.Trigger>
      <Tooltip.Content className={tooltipClass} placement={tooltipPlacement}>
        {isOn ? "Disable subtitles" : "Enable subtitles"}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}

export function PIP({ tooltipPlacement }: MediaButtonProps) {
  const isActive = useMediaState("pictureInPicture");
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <PIPButton className={buttonClass}>
          {isActive ? (
            <PictureInPictureExitIcon className={buttonsSizeClass} />
          ) : (
            <PictureInPictureIcon className={buttonsSizeClass} />
          )}
        </PIPButton>
      </Tooltip.Trigger>
      <Tooltip.Content className={tooltipClass} placement={tooltipPlacement}>
        {isActive ? "Exit PIP" : "Enter PIP"}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}

interface ChatButtonProps {
  enabled: boolean;
  onToggle: () => void;
}

export function Chat({ enabled, onToggle }: ChatButtonProps) {
  const ChatIcon = enabled ? LuMessageCircleMore : LuMessageCircleOff;

  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          aria-label="Floating chat in fullscreen"
          aria-pressed={enabled}
          onClick={onToggle}
          className={`${buttonClass} ${pressedButtonClass} aria-[pressed=false]:text-neutral-400`}
        >
          <ChatIcon size={20} aria-hidden />
        </button>
      </Tooltip.Trigger>
      <Tooltip.Content className={tooltipClass} placement="top end">
        {enabled ? "Hide" : "Show"} floating chat in fullscreen
      </Tooltip.Content>
    </Tooltip.Root>
  );
}

export function Fullscreen({ tooltipPlacement }: MediaButtonProps) {
  const isActive = useMediaState("fullscreen");
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <FullscreenButton className={buttonClass}>
          {isActive ? (
            <FullscreenExitIcon className={buttonsSizeClass} />
          ) : (
            <FullscreenIcon className={buttonsSizeClass} />
          )}
        </FullscreenButton>
      </Tooltip.Trigger>
      <Tooltip.Content className={tooltipClass} placement={tooltipPlacement}>
        {isActive ? "Exit Fullscreen" : "Enter Fullscreen"}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}
