import assert from "node:assert/strict";
import test from "node:test";
import {
  CAM_DIST_MAX,
  CAM_DIST_MIN,
  CAM_PAN_LIMIT,
  CAM_POLAR_MAX,
  CAM_POLAR_MIN,
  CAM_ZOOM_STEP,
  SIM_DT,
  STALL_REPLAN_SEC,
  clampCamera,
  createWorld,
  findPath,
  reservedKeys,
  stepWorld,
  tryHold,
  EMOTE_MAX_SEC,
  EMOTE_MIN_SEC,
  PHASE_OFFSETS,
  emoteDelay,
  phaseOffset,
  zoomCamera,
} from "../src/life.js";

const wall = [
  [false, false, false],
  [false, true, false],
  [false, false, false],
];

test("path avoids the blocked cell and is a shortest 4-step detour", () => {
  const path = findPath(wall, 0, 1, 2, 1, 3, 3);
  assert.deepEqual(path, [
    { c: 0, r: 2 },
    { c: 1, r: 2 },
    { c: 2, r: 2 },
    { c: 2, r: 1 },
  ]);
  for (const step of path) assert.equal(wall[step.r][step.c], false);
  const open = findPath(wall, 0, 0, 2, 0, 3, 3);
  assert.deepEqual(open, [{ c: 1, r: 0 }, { c: 2, r: 0 }]);
  assert.equal(open.length, 2);
  assert.deepEqual(findPath(wall, 0, 0, 1, 1, 3, 3), []);
  assert.deepEqual(findPath(wall, 1, 0, 1, 0, 3, 3), []);
});

function pin(world, id, c, r) {
  const actor = world.actors.find((item) => item.id === id);
  actor.col = c;
  actor.row = r;
  actor.hold = null;
  actor.path = [];
  actor.commanded = true;
  actor.greetCd = 30;
  actor.followLeft = 0;
  return actor;
}

test("no two characters reserve the same cell", () => {
  const world = createWorld(4, () => 0.25);
  const penguin = world.actors.find((actor) => actor.id === "penguin");
  const pet = world.actors.find((actor) => actor.id === "pet");
  assert.equal(tryHold(world, pet, penguin.col, penguin.row), false);
  let held = null;
  for (let r = 0; r < world.blocked.length && !held; r += 1) {
    for (let c = 0; c < world.blocked[r].length; c += 1) {
      if (!world.blocked[r][c] && tryHold(world, pet, c, r)) {
        held = { c, r };
        break;
      }
    }
  }
  assert.ok(held);
  assert.equal(tryHold(world, penguin, held.c, held.r), false);
  pet.hold = null;
  for (let i = 0; i < 240; i += 1) {
    stepWorld(world, SIM_DT);
    const keys = reservedKeys(world);
    assert.equal(new Set(keys).size, keys.length);
  }
});

function stalled() {
  const world = createWorld(0, () => 0);
  const penguin = pin(world, "penguin", 2, 2);
  const pet = pin(world, "pet", 3, 2);
  pet.state = "act";
  pet.timer = 30;
  penguin.state = "walk";
  penguin.path = [{ c: 3, r: 2 }];
  penguin.stall = 0;
  penguin.activity = null;
  return { world, penguin };
}

test("a stalled character re-plans when the wait reaches the timeout", () => {
  const early = stalled();
  stepWorld(early.world, STALL_REPLAN_SEC * 0.5);
  assert.deepEqual(early.penguin.path, [{ c: 3, r: 2 }]);
  assert.equal(early.penguin.state, "walk");
  const due = stalled();
  stepWorld(due.world, STALL_REPLAN_SEC);
  const stillStuck = due.penguin.state === "walk"
    && due.penguin.path.length === 1
    && due.penguin.path[0].c === 3
    && due.penguin.path[0].r === 2;
  assert.equal(stillStuck, false);
});

test("camera clamps hold under extreme input", () => {
  const hi = clampCamera({ azimuth: 100, polar: -8, distance: 1000, panX: 40, panZ: -40 });
  assert.equal(hi.polar, CAM_POLAR_MIN);
  assert.equal(hi.distance, CAM_DIST_MAX);
  assert.equal(hi.panX, CAM_PAN_LIMIT);
  assert.equal(hi.panZ, -CAM_PAN_LIMIT);
  assert.ok(hi.azimuth <= Math.PI && hi.azimuth >= -Math.PI);
  assert.ok(Math.abs(hi.azimuth - (100 - 32 * Math.PI)) < 1e-9);
  assert.deepEqual(clampCamera(hi), hi);
  const lo = clampCamera({ azimuth: -100, polar: 8, distance: -4, panX: -40, panZ: 40 });
  assert.equal(lo.polar, CAM_POLAR_MAX);
  assert.equal(lo.distance, CAM_DIST_MIN);
  assert.equal(lo.panX, -CAM_PAN_LIMIT);
  assert.equal(lo.panZ, CAM_PAN_LIMIT);
  assert.deepEqual(clampCamera(lo), lo);
  const capped = zoomCamera({ azimuth: 0, polar: 1, distance: CAM_DIST_MIN + 1, panX: 0, panZ: 0 }, 1);
  assert.equal(capped.distance, CAM_DIST_MIN);
  const stepped = zoomCamera({ azimuth: 0, polar: 1, distance: 20, panX: 0, panZ: 0 }, -1);
  assert.equal(stepped.distance, 20 + CAM_ZOOM_STEP);
  assert.ok(stepped.distance < CAM_DIST_MAX);
});

test("no two characters share an idle phase", () => {
  assert.equal(new Set(PHASE_OFFSETS).size, PHASE_OFFSETS.length);
  for (let i = 0; i < PHASE_OFFSETS.length; i += 1) {
    assert.equal(phaseOffset(i), PHASE_OFFSETS[i]);
    assert.notEqual(phaseOffset(i), phaseOffset((i + 1) % PHASE_OFFSETS.length));
  }
  const world = createWorld(4, () => 0.4);
  const phases = world.actors.map((actor) => actor.phase0);
  assert.equal(new Set(phases).size, phases.length);
});

test("emote interval stays within 6 to 15 seconds", () => {
  assert.equal(EMOTE_MIN_SEC, 6);
  assert.equal(EMOTE_MAX_SEC, 15);
  for (const unit of [0, 0.25, 0.5, 0.75, 1]) {
    const delay = emoteDelay(unit);
    assert.ok(delay >= 6 && delay <= 15);
  }
  assert.equal(emoteDelay(0), 6);
  assert.equal(emoteDelay(1), 15);
  const world = createWorld(4, () => 0.4);
  for (const actor of world.actors) {
    assert.ok(actor.emoteIn >= 6 && actor.emoteIn <= 15);
  }
  const waits = world.actors.map((actor) => actor.emoteIn);
  assert.equal(new Set(waits).size, waits.length);
});
