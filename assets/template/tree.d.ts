export interface Tree {
  /** Stops the loop and removes all listeners. */
  destroy(): void;
  /** Plays the intro again on a bare tree. */
  replay(): void;
  /** For checks: freezes the coiling at a fraction from 0 to 1. */
  at(fraction: number): void;
  /** For checks: frame time, ornaments, garland and snow. */
  info(): Record<string, unknown>;
}

export interface TreeOptions {
  calm?: boolean;
  podium?: boolean;
  lightPage?: boolean;
  signEvery?: number;
  lightsOn?: number;
  onLost?: () => void;
  onSound?: (kind: 'hang' | 'puff' | 'bell' | 'brush' | 'rustle' | 'lights' | 'dark', force: number) => void;
  onGlow?: (level: number) => void;
}

/** Returns null when the browser has no WebGL2. */
export function createTree(canvas: HTMLCanvasElement, stage: HTMLElement, options?: TreeOptions): Tree | null;
