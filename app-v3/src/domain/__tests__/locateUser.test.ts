import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COARSE_ACCURACY_METERS,
  formatLocateAccuracy,
  formatLocationLabel,
  formatNearbyDistance,
  GPS_HIGH_TIMEOUT_MS,
  GPS_LOW_MAXIMUM_AGE_MS,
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

describe("locateUser", () => {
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
    expect(calls[1]).toMatchObject({ timeout: GPS_LOW_TIMEOUT_MS, maximumAge: GPS_LOW_MAXIMUM_AGE_MS });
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

  it("정확도 문구는 출처를 숨기지 않고, 500m를 넘으면 정확하다고 말하지 않는다", () => {
    expect(formatLocateAccuracy("gps", 15)).toBe("GPS · 약 15m");
    expect(formatLocateAccuracy("gps", 14.6)).toBe("GPS · 약 15m");
    expect(formatLocateAccuracy("manual")).toBe("직접 선택");
    expect(formatLocateAccuracy("ip", 20_000)).toBe("대략 위치(IP) · 정확하지 않아요");
    expect(formatLocateAccuracy("gps", COARSE_ACCURACY_METERS)).toBe("GPS · 약 500m");
    expect(formatLocateAccuracy("gps", COARSE_ACCURACY_METERS + 1)).toBe("대략 위치(GPS) · 약 501m — 정확하지 않아요");
    expect(formatLocationLabel("역삼동", "gps", 15)).toBe("역삼동 · GPS · 약 15m");
    expect(formatLocationLabel("서울", "ip")).toBe("서울 · 대략 위치(IP) · 정확하지 않아요");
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
