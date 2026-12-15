# Skeleton Card: PixiJS v8 2.5D Interactive Village Engine

- **Adopted Base**: `pixijs/pixijs` (`pixi.js@8.23.0`)
- **License**: MIT (permissive — dependency adoption permitted)
- **Role**: Frontier open-source 2D/2.5D WebGL/WebGPU HTML5 game engine for `Village3DStage` (내 마을).
- **Why Adopt (Adopt → Adapt → Differentiate)**:
  - **Adopt**: Real GPU-accelerated WebGL2/Canvas stage (`PIXI.Application`), hierarchical depth containers, `PIXI.DisplacementFilter` micro-parallax warp, `PIXI.Ticker` fixed-feel game loop, interactive hit-testing, and high-FPS star/petal/firefly particle emitters.
  - **Adapt**: Layer our existing storybook village panoramas (`public/art/village/stage-{1,3,5}.webp`) with a procedural depth-displacement texture so camera pan, inertial zoom (1.0x–2.1x), and tilt shift foreground/midground/sky subtly without rebuilding low-poly 3D meshes.
  - **Differentiate**: Drive autonomous recycling-bin characters (페트링·캔돌이), user chat, and bottom-to-top white scanline 3D dot collectible spawns through shared deterministic state machines from `@frontier/workframe` (`scene-actor.mjs`).
- **Analogy Boundary / Limits**: 2.5D displacement + multi-plane parallax creates a strong free-camera illusion within bounded pan/zoom ranges (`±22%` pan, `1.0x–2.1x` zoom), not full 360° behind-building 3D orbit.
