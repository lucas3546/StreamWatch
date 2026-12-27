import type { ReactNode } from "react";

interface FormContainerProps {
  children: ReactNode;
  className?: string;
  compact?: boolean;
}

export default function FormContainer({
  children,
  className = "",
  compact = false,
}: FormContainerProps) {
  return (
    <div
      className={`
        mx-auto my-4 flex w-full flex-col gap-3 overflow-y-auto p-4
        sm:my-8 sm:rounded-2xl sm:border sm:border-defaultbordercolor sm:bg-neutral-900 sm:p-7 sm:shadow-xl
        ${compact ? "max-w-md" : "max-w-3xl"}
        ${className}
      `}
    >
      {children}
    </div>
  );
}
