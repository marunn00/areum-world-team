import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COARSE_ACCURACY_METERS,
  createLocationFlow,
  locationPromptState,
  formatLocateAccuracy,
  formatLocationLabel,
  formatNearbyDistance,
  GPS_HIGH_TIMEOUT_MS,
  GPS_LOW_TIMEOUT_MS,
  IP_ASSUMED_ACCURACY_METERS,
  IP_GEO_ENDPOINT,
  IP_LOOKUP_NOTICE,
  IP_LOOKUP_TIMEOUT_MS,
  LOCATE_CHAIN_BUDGET_MS,
  locateFailureMessage,
  locateUser,
  MSG_BRAVE,
  MSG_CANCELLED,
  MSG_DENIED,
  MSG_INSECURE,
  MSG_MAC_DENIED,
  MSG_TIMEOUT,
  MSG_UNAVAILABLE,
  type LocateEnv,
  type LocateGeo,
} from "../locateUser";

const secureEnv: LocateEnv = {
  brave: false,
  macDesktop: false,
  insecureContext: false,
  hasGeolocation: true,
};

function position(accuracy: number, lat = 37.51, lon = 127.04): GeolocationPosition {
  const coords: GeolocationCoordinates = {
    latitude: lat,
    longitude: lon,
    accuracy,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
    toJSON() {
      return { latitude: lat, longitude: lon, accuracy };
    },
  };
  return {
    coords,
    timestamp: 1_700_000_000_000,
    toJSON() {
      return { coords: coords.toJSON(), timestamp: 1_700_000_000_000 };
    },
  };
}

function geoError(code: number): GeolocationPositionError {
  return { code, message: "RAW_ENGINE_ERROR", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError;
}

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as Response;
}

function abortError(): Error {
  const err = new Error("aborted");
  err.name = "AbortError";
  return err;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("휴대폰 위치 권한", () => {
  it.each([
    [true, "unknown", "ask"], [true, "prompt", "ask"], [true, "granted", "none"], [true, "denied", "denied-help"],
    [false, "unknown", "none"], [false, "prompt", "none"], [false, "granted", "none"], [false, "denied", "none"],
  ] as const)("휴대폰 %s, 권한 %s → %s", (isPhone, permission, expected) => {
    expect(locationPromptState({ isPhone, permission })).toBe(expected);
  });

  it("허용을 눌러야 한 번만 측정하고 거부하면 도움말을 보여요", () => {
    const flow = createLocationFlow();
    const measure = vi.fn(), manual = vi.fn();
    expect(flow.start("ask", measure)).toBe("ask");
    expect(measure).not.toHaveBeenCalled();
    flow.choose("measure", measure, manual);
    flow.choose("measure", measure, manual);
    expect(flow.start("denied-help", measure)).toBe("denied-help");
    flow.choose("manual", measure, manual);
    expect(measure).toHaveBeenCalledTimes(1);
    expect(manual).toHaveBeenCalledTimes(1);
  });

  it("나중에를 누르면 같은 세션에서 다시 설명하지 않아요", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { setItem: data.set.bind(data), getItem: data.get.bind(data) });
    try {
      const measure = vi.fn();
      const flow = createLocationFlow();
      flow.start("ask", measure);
      flow.choose("later", measure, vi.fn());
      expect(measure).not.toHaveBeenCalled();
      expect(createLocationFlow().start("ask", measure)).toBe("none");
      expect(measure).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });
});

describe("locateUser", () => {
  function watch() {
    let emit: PositionCallback = () => {};
    let fail: PositionErrorCallback = () => {};
    const onRefining = vi.fn();
    const fetchImpl = vi.fn();
    const geo: LocateGeo = {
      getCurrentPosition: vi.fn(),
      watchPosition(success, error) { emit = success; fail = error!; return 7; },
      clearWatch: vi.fn(),
    };
    const ctrl = new AbortController();
    const result = locateUser({ geolocation: geo, signal: ctrl.signal, env: secureEnv, onRefining, fetchImpl });
    return { geo, ctrl, result, emit, fail, onRefining, fetchImpl };
  }

  it("일시적인 신호 오류 뒤에도 늦게 도착한 GPS를 기다리고 더 나은 좌표만 지도에 보내요", async () => {
    const { emit, fail, result, onRefining, fetchImpl, geo } = watch();
    fail(geoError(2));
    emit(position(800));
    emit(position(28, 37.52, 127.05));
    emit(position(90));
    await vi.advanceTimersByTimeAsync(12_000);
    expect(onRefining.mock.calls.map(([fix]) => [fix.lat, fix.lon, fix.accuracyMeters])).toEqual([
      [37.51, 127.04, 800], [37.52, 127.05, 28],
    ]);
    emit(position(20, 37.53, 127.06));
    await expect(result).resolves.toMatchObject({ lat: 37.53, lon: 127.06, accuracyMeters: 20 });
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("보정 중 권한이 취소돼도 IP로 측정 위치를 덮지 않아요", async () => {
    const { emit, fail, result, fetchImpl } = watch();
    emit(position(35));
    fail(geoError(1));
    await expect(result).resolves.toEqual({ ok: false, message: MSG_DENIED });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("거친 위치를 계속 보정하고 목표에 도달하면 바로 멈춰요", async () => {
    const { emit, geo, result } = watch();
    emit(position(1200));
    emit(position(80));
    expect(geo.clearWatch).not.toHaveBeenCalled();
    emit(position(18));
    await expect(result).resolves.toMatchObject({ source: "gps", accuracyMeters: 18 });
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("시간이 끝나면 마지막 위치가 아닌 가장 정확한 위치를 써요", async () => {
    const { emit, result } = watch();
    emit(position(1100));
    emit(position(80, 37.55));
    emit(position(900));
    await vi.advanceTimersByTimeAsync(GPS_HIGH_TIMEOUT_MS);
    await expect(result).resolves.toMatchObject({ lat: 37.55, accuracyMeters: 80 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("보정 중 취소하면 뒤늦은 응답을 무시해요", async () => {
    const { emit, ctrl, geo, result } = watch();
    emit(position(800));
    ctrl.abort();
    emit(position(5));
    await expect(result).resolves.toMatchObject({ aborted: true });
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("고정밀을 먼저 물어보고, 시간 초과면 저정밀을 한 번만 다시 시도한다", async () => {
    const calls: PositionOptions[] = [];
    let attempts = 0;
    const geo: LocateGeo = {
      getCurrentPosition(success, _error, options) {
        calls.push({ ...options });
        attempts += 1;
        if (attempts === 1) return;
        success(position(90));
      },
    };
    const fetchImpl = vi.fn();
    const pending = locateUser({ geolocation: geo, fetchImpl, env: secureEnv });
    await vi.advanceTimersByTimeAsync(GPS_HIGH_TIMEOUT_MS);
    const result = await pending;

    expect(calls.map((c) => c.enableHighAccuracy)).toEqual([true, false]);
    expect(calls[0]).toMatchObject({ timeout: GPS_HIGH_TIMEOUT_MS, maximumAge: 0 });
    expect(calls[1]).toMatchObject({ timeout: GPS_LOW_TIMEOUT_MS, maximumAge: 0 });
    expect(result).toMatchObject({ ok: true, source: "network", lat: 37.51, lon: 127.04, accuracyMeters: 90 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("브라우저가 시간 초과나 신호 없음을 알려도 저정밀은 한 번만 이어진다", async () => {
    const codes = [3, 0];
    const calls: boolean[] = [];
    const geo: LocateGeo = {
      getCurrentPosition(success, error, options) {
        calls.push(Boolean(options?.enableHighAccuracy));
        const code = codes[calls.length - 1];
        if (code) error?.(geoError(code));
        else success(position(40));
      },
    };
    const result = await locateUser({ geolocation: geo, fetchImpl: vi.fn(), env: secureEnv });
    expect(calls).toEqual([true, false]);
    expect(result).toMatchObject({ ok: true, source: "network", accuracyMeters: 40 });
  });

  it("권한 거부 뒤에는 GPS를 다시 묻지 않고 IP 대략 위치로 넘어간다", async () => {
    const calls: boolean[] = [];
    const notices: string[] = [];
    const geo: LocateGeo = {
      getCurrentPosition(_success, error, options) {
        calls.push(Boolean(options?.enableHighAccuracy));
        error?.(geoError(1));
      },
    };
    let requestInit: RequestInit | undefined;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requestInit = init;
      expect(String(input)).toBe(IP_GEO_ENDPOINT);
      expect(String(input)).not.toMatch(/37\.|127\.|lat|lon/);
      return jsonResponse({ latitude: "37.55", longitude: "126.97", city: "서울", accuracy: 20 });
    });
    const result = await locateUser({
      geolocation: geo,
      fetchImpl,
      env: { ...secureEnv, macDesktop: true },
      ipNoticeSeen: false,
      onNotice: (text) => notices.push(text),
      markIpNoticeSeen: () => undefined,
    });

    expect(calls).toEqual([true]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(requestInit?.method).toBe("GET");
    expect(requestInit?.body).toBeUndefined();
    expect(notices).toEqual([IP_LOOKUP_NOTICE]);
    expect(result).toMatchObject({
      ok: true,
      source: "ip",
      lat: 37.55,
      lon: 126.97,
      accuracyMeters: 20_000,
      placeLabel: "서울",
      notice: IP_LOOKUP_NOTICE,
      hint: MSG_MAC_DENIED,
    });
    if (result.ok) expect(result.hint).not.toContain("RAW_ENGINE_ERROR");
  });

  it("이미 알림을 본 뒤에는 같은 문구를 다시 띄우지 않는다", async () => {
    const geo: LocateGeo = {
      getCurrentPosition(_success, error) {
        error?.(geoError(1));
      },
    };
    const notices: string[] = [];
    const result = await locateUser({
      geolocation: geo,
      fetchImpl: async () => jsonResponse({ latitude: 37.5, longitude: 127 }),
      env: secureEnv,
      ipNoticeSeen: true,
      onNotice: (text) => notices.push(text),
    });
    expect(notices).toEqual([]);
    expect(result).toMatchObject({ ok: true, source: "ip", notice: undefined, accuracyMeters: IP_ASSUMED_ACCURACY_METERS });
  });

  it("직접 고른 장소가 있으면 IP 조회로 바꾸지 않는다", async () => {
    const geo: LocateGeo = {
      getCurrentPosition(_success, error) {
        error?.(geoError(1));
      },
    };
    const fetchImpl = vi.fn();
    const result = await locateUser({ geolocation: geo, fetchImpl, env: secureEnv, skipIp: true });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, message: MSG_DENIED });
  });

  it("http 주소에서는 GPS를 부르지 않고 https 안내를 남긴다", async () => {
    const geo: LocateGeo = { getCurrentPosition: vi.fn() };
    const fetchImpl = vi.fn(async () => jsonResponse(null, false));
    const result = await locateUser({
      geolocation: geo,
      fetchImpl,
      env: { ...secureEnv, insecureContext: true },
      ipNoticeSeen: true,
    });
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, message: MSG_INSECURE });
  });

  it("기다리다가 취소하면 다음 시도와 IP 조회를 하지 않는다", async () => {
    const calls: number[] = [];
    const geo: LocateGeo = {
      getCurrentPosition(_success, _error, options) {
        calls.push(options?.timeout ?? 0);
      },
    };
    const fetchImpl = vi.fn();
    const ctrl = new AbortController();
    const pending = locateUser({ geolocation: geo, fetchImpl, env: secureEnv, signal: ctrl.signal });
    ctrl.abort();
    const result = await pending;
    expect(result).toEqual({ ok: false, aborted: true, message: MSG_CANCELLED });
    expect(calls).toEqual([GPS_HIGH_TIMEOUT_MS]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("전체 대기는 20초 안에서 끝나고 더 이상 GPS를 반복하지 않는다", async () => {
    expect(GPS_HIGH_TIMEOUT_MS + GPS_LOW_TIMEOUT_MS + IP_LOOKUP_TIMEOUT_MS).toBeLessThanOrEqual(LOCATE_CHAIN_BUDGET_MS);
    const calls: number[] = [];
    const geo: LocateGeo = {
      getCurrentPosition(_success, _error, options) {
        calls.push(options?.timeout ?? 0);
      },
    };
    const fetchImpl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (signal?.aborted) {
          reject(abortError());
          return;
        }
        signal?.addEventListener("abort", () => reject(abortError()));
      });
    });
    const pending = locateUser({ geolocation: geo, fetchImpl, env: secureEnv, ipNoticeSeen: true });
    await vi.advanceTimersByTimeAsync(LOCATE_CHAIN_BUDGET_MS);
    const result = await pending;
    expect(result).toEqual({ ok: false, message: MSG_TIMEOUT });
    expect(calls).toEqual([GPS_HIGH_TIMEOUT_MS, GPS_LOW_TIMEOUT_MS]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("IP 응답이 없으면 대략 위치 실패를 알린다", async () => {
    const geo: LocateGeo = {
      getCurrentPosition(_success, error) {
        error?.(geoError(2));
      },
    };
    const second: LocateGeo = {
      getCurrentPosition(success, error, options) {
        if (options?.enableHighAccuracy) error?.(geoError(2));
        else success(position(120));
      },
    };
    const failed = await locateUser({
      geolocation: geo,
      fetchImpl: async () => jsonResponse({ success: false }),
      env: secureEnv,
      ipNoticeSeen: true,
    });
    expect(failed).toEqual({ ok: false, message: MSG_UNAVAILABLE });
    const recovered = await locateUser({ geolocation: second, fetchImpl: vi.fn(), env: secureEnv });
    expect(recovered).toMatchObject({ ok: true, source: "network", accuracyMeters: 120 });
  });

  it("측정 요청 방식과 정확도, 대략 위치를 구분해요", () => {
    expect(formatLocateAccuracy("gps", 15)).toContain("GPS");
    expect(formatLocateAccuracy("gps", 14.6)).toContain("정확도 약 15 m");
    expect(formatLocateAccuracy("manual")).toBe("직접 선택");
    expect(formatLocateAccuracy("ip", 20_000)).toContain("약 20000 m");
    expect(formatLocateAccuracy("gps", COARSE_ACCURACY_METERS)).not.toContain("아니에요");
    expect(formatLocateAccuracy("gps", COARSE_ACCURACY_METERS + 1)).toContain("정확한 위치가 아니에요");
    expect(formatLocationLabel("역삼동", "gps", 15)).toContain("역삼동");
    expect(formatLocationLabel("서울", "ip")).toContain("서울 · IP 추정");
    expect(formatLocationLabel("강남역", "manual")).toBe("강남역 · 직접 선택");
    expect(formatNearbyDistance(320, false)).toBe("320m");
    expect(formatNearbyDistance(320, true)).toBe("대략 320m");
    expect(locateFailureMessage(1, { ...secureEnv, macDesktop: true, brave: true })).toBe(MSG_MAC_DENIED);
    expect(MSG_MAC_DENIED).toContain("시스템 설정 > 개인정보 보호 및 보안 > 위치 서비스에서 브라우저 허용");
    expect(locateFailureMessage(1, { ...secureEnv, insecureContext: true, macDesktop: true })).toBe(MSG_INSECURE);
    expect(locateFailureMessage(2, { ...secureEnv, brave: true })).toBe(MSG_BRAVE);
    expect(locateFailureMessage(1, { ...secureEnv, brave: true })).toBe(MSG_BRAVE);
    expect(locateFailureMessage(3, secureEnv)).toBe(MSG_TIMEOUT);
    expect(locateFailureMessage(1, secureEnv)).toBe(MSG_DENIED);
  });
});
