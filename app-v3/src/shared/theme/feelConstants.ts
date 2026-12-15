/**
 * Named Perceptual & Tactile Feel Constants (Lexicon Calibration / Design Unified).
 * Every timing, grace window, and 3D stage dimension is centralized for deterministic tuning.
 */
export const FEEL_CONSTANTS = Object.freeze({
  /** Base spacing quantum (px) */
  GRID_UNIT_PX: 4,
  /** Maximum delay before visual acknowledgment on button/bin tap (ms) */
  INSTANT_FEEDBACK_MS: 80,
  /** Forgiving grace window for interactive taps & mini-game bin drops (ms) */
  COYOTE_TIME_MS: 120,
  /** Brief tactile confirmation pause before celebratory jump (frames @ 60fps ≈ 67ms) */
  HITSTOP_FRAMES: 4,
  /** Retro RPG dialogue typewriter step interval (ms/char) */
  TYPEWRITER_STEP_MS: 24,
  /** Modal enter/exit stepped duration (ms) */
  MODAL_TRANSITION_MS: 220,
  /** Floating +XP / +ECO popup lifetime (ms) */
  FLOAT_POPUP_MS: 950,
  /** High-quality 3D village stage height on mobile & desktop (px) */
  STAGE_3D_HEIGHT_MOBILE_PX: 400,
  STAGE_3D_HEIGHT_DESKTOP_PX: 520,
  /** WebGL devicePixelRatio ceiling for sharp visuals without GPU thermal throttling */
  WEBGL_MAX_DPR: 2,
});
