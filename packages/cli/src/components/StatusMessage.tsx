import { Text } from "ink";
import type { ReactNode } from "react";

export type StatusType = "success" | "error" | "warning" | "info";

interface StatusMessageProps {
  type: StatusType;
  children: ReactNode;
}

const statusConfig: Record<StatusType, { icon: string; color: string }> = {
  success: { icon: "✅", color: "green" },
  error: { icon: "❌", color: "red" },
  warning: { icon: "⚠️", color: "yellow" },
  info: { icon: "ℹ️", color: "blue" },
};

export function StatusMessage({ type, children }: StatusMessageProps) {
  const { icon, color } = statusConfig[type];

  return (
    <Text>
      <Text color={color} bold>
        {icon}
      </Text>{" "}
      {children}
    </Text>
  );
}
