import { type ReactNode } from "react";

interface RoomGridProps {
  children: ReactNode;
}

export default function RoomGrid({ children }: RoomGridProps) {
  return (
    <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))]">
      {children}
    </div>
  );
}
