import { useEffect, useRef, useState } from "react";
import { BIN_FRIENDS } from "@/shared/pixel/sprites";
import { FEEL_CONSTANTS } from "@/shared/theme/feelConstants";
import { mount } from "./src/town-stage.src.js";

const colors = Object.fromEntries(BIN_FRIENDS.map(({ k, c }) => [k, c.B]));
const levels = [0, 1, 3, 6, 10];

const ACTORS = ["penguin", "pet", "plastic", "carton", "paper", "can"] as const;

export function WinterVillage({ count }: { count: number }) {
  const level = levels.filter(n => count >= n).length - 1;
  const root = useRef<HTMLDivElement>(null);
  const initial = useRef(level);
  const stage = useRef<ReturnType<typeof mount> | null>(null);
  const followSink = useRef<(on: boolean) => void>(() => {});
  const [failed, setFailed] = useState(false);
  const [follow, setFollow] = useState(false);
  followSink.current = setFollow;
  useEffect(() => {
    if (!root.current || failed) return;
    const fail = () => setFailed(true);
    try {
      stage.current = mount(
        root.current,
        initial.current,
        colors,
        FEEL_CONSTANTS.HITSTOP_FRAMES * 1000 / 60,
        fail,
        (on) => followSink.current(on),
      );
    } catch {
      fail();
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, [failed]);
  useEffect(() => stage.current?.setStage(level, true), [level]);
  return (
    <div className="winter-scene" ref={root}>
      {failed ? <div className="stage-fallback">입체 마을을 열지 못했어요. 위에서 픽셀 게임을 선택해 주세요.</div> : <>
        <canvas tabIndex={0} aria-label={`겨울 마을 ${level + 1}단계, 배출 ${count}회`} />
        {ACTORS.map(id => <p key={id} data-actor={id} className="winter-bubble" />)}
        <div className="winter-cam" role="toolbar" aria-label="시야 조정">
          <button type="button" onClick={() => stage.current?.nudge("in")}>확대</button>
          <button type="button" onClick={() => stage.current?.nudge("out")}>축소</button>
          <button type="button" onClick={() => stage.current?.nudge("left")}>왼쪽 회전</button>
          <button type="button" onClick={() => stage.current?.nudge("right")}>오른쪽 회전</button>
          <button type="button" onClick={() => stage.current?.nudge("home")}>처음 시야</button>
          <button type="button" aria-pressed={follow} onClick={() => stage.current?.nudge("follow")}>따라가기</button>
        </div>
      </>}
    </div>
  );
}
