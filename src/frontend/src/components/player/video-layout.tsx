import captionStyles from "./captions.module.css";
import "./video-layout.module.css";

import { Captions, Controls } from "@vidstack/react";

import * as Buttons from "./buttons";
import * as Menus from "./menus";
import * as Sliders from "./sliders";
import { TimeGroup } from "./time-group";
import { useRoomStore } from "../../stores/roomStore";
import LiveBadge from "../badge/LiveBadge";

export interface VideoLayoutProps {
  thumbnails?: string;
}

export function VideoLayout({ thumbnails }: VideoLayoutProps) {
  const isLeader = useRoomStore((state) => state.isLeader);
  return (
    <>
      <Captions
        className={`${captionStyles.captions}  media-preview:opacity-0 media-controls:bottom-[85px] opacity-100 absolute inset-0 bottom-4 z-10 select-none break-words  transition-[opacity,bottom] duration-300`}
      />
      <Controls.Root
        className="absolute inset-0 z-10 flex flex-col
          opacity-0 transition-opacity
          data-[visible]:opacity-100"
      >
        <div className="bg-neutral-900 mt-auto">
          {isLeader && (
            <Controls.Group className="md:hidden w-[95%] items-center px-2">
              <Sliders.Time thumbnails={thumbnails} />
            </Controls.Group>
          )}

          <Controls.Group className="flex w-full items-center px-2 ">
            {(isLeader && <Buttons.Play tooltipPlacement="top start" />) || (
              <LiveBadge />
            )}

            <Buttons.Mute tooltipPlacement="top" />
            <Sliders.Volume />
            <TimeGroup />
            {isLeader && (
              <Controls.Group className="hidden md:flex w-full items-center  px-2 ">
                <Sliders.Time thumbnails={thumbnails} />
              </Controls.Group>
            )}
            <div className="flex-1"></div>
            {/*
            <Buttons.Caption tooltipPlacement="top" />
             */}
            <Menus.Settings placement="top end" tooltipPlacement="top" />
            {/* <Buttons.PIP tooltipPlacement="top" /> */}

            <Buttons.Fullscreen tooltipPlacement="top end" />
          </Controls.Group>
        </div>
      </Controls.Root>
    </>
  );
}
