import { Box, Text } from "ink";
import { useEffect, useState } from "react";

export interface SpinnerProps {
  /**
   * Type of a spinner.
   * See [cli-spinners](https://github.com/sindresorhus/cli-spinners) for available spinners.
   *
   * @default dots
   */
  type?: SpinnerName;

  /**
   * Message to display next to the spinner.
   */
  message?: string;
}

export type SpinnerName = keyof typeof spinners;

const spinners = {
  dots: {
    interval: 80,
    frames: ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"],
  },
};

/**
 * Spinner.
 */
export function Spinner({ type = "dots", message }: SpinnerProps) {
  const [frame, setFrame] = useState(0);
  const spinner = spinners[type];

  useEffect(() => {
    const timer = setInterval(() => {
      setFrame((previousFrame) => {
        const isLastFrame = previousFrame === spinner.frames.length - 1;
        return isLastFrame ? 0 : previousFrame + 1;
      });
    }, spinner.interval);

    return () => {
      clearInterval(timer);
    };
  }, [spinner]);

  if (message) {
    return (
      <Box>
        <Text color="cyan">
          <Text>{spinner.frames[frame]}</Text>
        </Text>
        <Text> {message}</Text>
      </Box>
    );
  }

  return <Text>{spinner.frames[frame]}</Text>;
}
