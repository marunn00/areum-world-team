export function mount(
  frame: HTMLDivElement,
  initial: number,
  colors: Record<string, string>,
  holdMs: number,
  onFailure: () => void,
  onFollow?: (on: boolean) => void,
): {
  setStage(stage: number, changed: boolean): void;
  nudge(action: "in" | "out" | "left" | "right" | "home" | "follow"): boolean;
  dispose(): void;
};
