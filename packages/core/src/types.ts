export interface MonitorAnchor {
  /** Unique identifier for the monitor */
  id: string;
  /** Display name of the monitor */
  name: string;
  /** Width of the monitor in pixels */
  width: number;
  /** Height of the monitor in pixels */
  height: number;
  /** X coordinate of the monitor's position */
  x: number;
  /** Y coordinate of the monitor's position */
  y: number;
  /** Whether this is the primary monitor */
  isPrimary: boolean;
  /** Scale factor for high-DPI displays */
  scaleFactor: number;
}

export interface WindowAnchor {
  /** Unique identifier for the window */
  id: string;
  /** Title of the window */
  title: string;
  /** Application name that owns the window */
  appName: string;
  /** X coordinate of the window's position */
  x: number;
  /** Y coordinate of the window's position */
  y: number;
  /** Width of the window in pixels */
  width: number;
  /** Height of the window in pixels */
  height: number;
  /** Whether the window is minimized */
  isMinimized: boolean;
  /** Whether the window is maximized */
  isMaximized: boolean;
  /** Whether the window is currently visible */
  isVisible: boolean;
  /** ID of the monitor containing this window */
  monitorId: string;
}

export interface LayoutAnchor {
  /** Unique identifier for this layout state */
  id: string;
  /** Human-readable name for this layout */
  name: string;
  /** Timestamp when this layout was saved */
  timestamp: Date;
  /** Configuration of monitors when this layout was saved */
  monitors: MonitorAnchor[];
  /** Window positions and states in this layout */
  windows: WindowAnchor[];
  /** Hash of the monitor setup for quick comparison */
  monitorHash: string;
}
