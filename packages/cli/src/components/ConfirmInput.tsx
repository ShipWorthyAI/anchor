import { Text, useInput } from "ink";
import { useState } from "react";

interface ConfirmInputProps {
  onSubmit: (confirmed: boolean) => void;
}

export function ConfirmInput({ onSubmit }: ConfirmInputProps) {
  const [value, setValue] = useState("");

  useInput((input, key) => {
    if (key.return) {
      const confirmed =
        value.toLowerCase() === "y" || value.toLowerCase() === "yes";
      onSubmit(confirmed);
      return;
    }

    if (key.backspace || key.delete) {
      setValue((prev) => prev.slice(0, -1));
      return;
    }

    if (input && !key.ctrl && !key.meta) {
      setValue((prev) => prev + input);
    }
  });

  return <Text color="cyan">{value}</Text>;
}
