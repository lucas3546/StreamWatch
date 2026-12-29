import { useContext, useEffect, useId, useRef } from "react";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";

import { FullscreenModalContext } from "./FullscreenModalContext";

interface BaseModalProps {
  blurBackground: boolean;
  title?: string;
  openButtonContent: React.ReactNode;
  openButtonClassname: string;
  children: React.ReactNode;
  footerButtons?: React.ReactNode;
  isOpen: boolean;
  setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function BaseModal({
  blurBackground = false,
  title,
  openButtonClassname = "",
  openButtonContent,
  children,
  footerButtons,
  isOpen,
  setIsOpen,
}: BaseModalProps) {
  const fullscreen = useContext(FullscreenModalContext);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!fullscreen || !element) return;
    if (isOpen && !element.open) element.showModal();
    if (!isOpen && element.open) element.close();
  }, [fullscreen, isOpen]);

  const panelClass = "max-w-md w-full bg-neutral-900 max-h-[90dvh] overflow-y-auto rounded-2xl shadow-2xl border border-neutral-700 p-6 text-center space-y-4";
  const titleClass = "text-xl font-semibold text-white drop-shadow-sm";
  const content = (
    <>
      {children}
      <div className="flex justify-center gap-4">
        <button
          type="button"
          className="bg-neutral-700 text-white py-2 px-3 rounded-2xl hover:bg-neutral-600 transition-colors cursor-pointer"
          onClick={() => setIsOpen(false)}
        >
          Close
        </button>
        {footerButtons}
      </div>
    </>
  );

  return (
    <>
      <button
        type="button"
        className={` ${openButtonClassname}`}
        onClick={() => setIsOpen(true)}
      >
        {openButtonContent}
      </button>

      {fullscreen ? (
        // A body-level Headless UI portal sits behind the fullscreen player.
        <dialog
          ref={dialog}
          aria-labelledby={titleId}
          onClose={() => setIsOpen(false)}
          onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (event.target === event.currentTarget &&
                (event.clientX < bounds.left || event.clientX > bounds.right ||
                 event.clientY < bounds.top || event.clientY > bounds.bottom)) {
              setIsOpen(false);
            }
          }}
          className={`${panelClass} fixed inset-0 m-auto w-[calc(100%-2rem)] text-white ${blurBackground ? "backdrop:bg-black/70 backdrop:backdrop-blur-sm" : ""}`}
        >
          <h2 id={titleId} className={titleClass}>{title}</h2>
          {content}
        </dialog>
      ) : (
        <Dialog open={isOpen} onClose={() => setIsOpen(false)} className="relative z-50">
          <div
            className={`fixed inset-0 flex w-screen items-center justify-center p-4 ${blurBackground && "bg-black/70 backdrop-blur-sm"}`}
          >
            <DialogPanel className={panelClass}>
              <DialogTitle className={titleClass}>{title}</DialogTitle>
              {content}
            </DialogPanel>
          </div>
        </Dialog>
      )}
    </>
  );
}
