import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  createLocationFlow, locationPromptState, type LocationPermission, type LocationPrompt,
} from "@/domain/locateUser";

export function LocationButton({ locating, retry, measure, manual }: {
  locating: boolean; retry: boolean; measure: () => void; manual: () => void;
}) {
  const [isPhone] = useState(() => window.matchMedia?.("(pointer: coarse)").matches ||
    /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
  const [permission, setPermission] = useState<LocationPermission>("unknown");
  const [flow] = useState(createLocationFlow);
  const [dialog, setDialog] = useState<LocationPrompt>("none");
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const title = useId();

  useEffect(() => {
    if (!isPhone || !navigator.permissions?.query) return;
    let active = true;
    let status: PermissionStatus | undefined;
    const update = () => {
      if (!status) return;
      setPermission(status.state);
      setDialog(current => current === "none" ? current : status?.state === "denied" ? "denied-help" : "ask");
    };
    void navigator.permissions.query({ name: "geolocation" }).then(result => {
      if (!active) return;
      status = result;
      update();
      status.addEventListener("change", update);
    }).catch(() => setPermission("unknown"));
    return () => {
      active = false;
      status?.removeEventListener("change", update);
    };
  }, [isPhone]);

  const open = dialog !== "none";
  useLayoutEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    const opener = trigger.current;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      opener?.focus({ preventScroll: true });
    };
  }, [open]);

  function choose(action: Parameters<typeof flow.choose>[0]) {
    setDialog("none");
    flow.choose(action, measure, manual);
  }

  return <>
    <button ref={trigger} type="button" className="btn pri" aria-disabled={locating}
      onClick={() => {
        if (!locating) setDialog(flow.start(locationPromptState({ isPhone, permission }), measure));
      }}>
      {locating ? "측정 중…" : retry ? "다시 측정" : "내 위치 찾기"}
    </button>
    {open && createPortal(
      <div className="qmodal-backdrop" onClick={event => {
        if (event.target === event.currentTarget) choose("close");
      }}>
        <div ref={panel} tabIndex={-1} className="qmodal-box location-permission" role="dialog"
          aria-modal="true" aria-labelledby={title} onKeyDown={event => {
            if (event.key === "Escape") {
              event.stopPropagation();
              choose("close");
            }
            if (event.key !== "Tab") return;
            const buttons = event.currentTarget.querySelectorAll("button");
            const first = buttons[0], last = buttons[buttons.length - 1];
            if (event.shiftKey && (event.target === first || event.target === panel.current)) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && event.target === last) {
              event.preventDefault();
              first.focus();
            }
          }}>
          <h2 id={title} className="qmodal-title">{dialog === "ask" ? "가까운 분리수거통을 찾으려면 위치가 필요해요" : "위치 권한이 꺼져 있어요"}</h2>
          {dialog === "denied-help" && <div>
            <p>아이폰은 설정 → 개인정보 보호 → 위치 서비스에서 Safari를 허용해 주세요.</p>
            <p>안드로이드는 Chrome → 설정 → 사이트 설정 → 위치에서 허용해 주세요.</p>
          </div>}
          <div>현재 위치로 기기에서 수거함까지의 거리를 계산해요. 이 앱은 측정한 좌표를 저장하거나 서버에 보내지 않아요. 기기에서 위치를 찾지 못하면 외부 서비스로 IP 기반 위치를 추정할 수 있어요.</div>
          <div className="qmodal-actions">
            <button type="button" className="btn pri" onClick={() => choose("measure")}>
              {dialog === "ask" ? "위치 허용하고 찾기" : "다시 시도"}
            </button>
            <button type="button" className="btn" onClick={() => choose("manual")}>서울 지도에서 직접 찍기</button>
            <button type="button" className="btn" onClick={() => choose(dialog === "ask" ? "later" : "close")}>
              {dialog === "ask" ? "나중에" : "닫기"}
            </button>
          </div>
        </div>
      </div>, document.body)}
  </>;
}
