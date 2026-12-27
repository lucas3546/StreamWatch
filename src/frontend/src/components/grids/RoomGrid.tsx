import { type ReactNode } from "react";

interface RoomGridProps {
  children: ReactNode;
}

export default function RoomGrid({ children }: RoomGridProps) {
  return (
    <div className="grid gap-3 sm:gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))]">
      {children}
    </div>
  );
}
