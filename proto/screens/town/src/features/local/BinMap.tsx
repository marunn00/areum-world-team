import { useEffect, useMemo, useRef, useState } from "react";
import * as gl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { createPortal } from "react-dom";
import { DROPOFF_KIND_META, type BinPosition, type OfficialMarker, type Point } from "@/domain/bins";
import type { MergedDropoff } from "@/domain/binMarkers";
import { buildCleanVectorStyle, buildWalkingHaloGeoJson } from "./mapStyles";
import { BinBadge, ROAD_NOTICE, STATION_NOTICE } from "./BinBadge";

const CLUSTER_RADIUS_PX = 48;
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function kindLabel(kind: string) {
  if (kind === "cigarette") return "담배꽁초";
  return kind in DROPOFF_KIND_META ? DROPOFF_KIND_META[kind as keyof typeof DROPOFF_KIND_META].short : kind;
}

function addBox(map: gl.Map, id: string, size: number) {
  const theme = getComputedStyle(map.getContainer());
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = theme.getPropertyValue("--ol");
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = theme.getPropertyValue("--yellow");
  ctx.fillRect(3, 3, size - 6, size - 6);
  map.addImage(id, ctx.getImageData(0, 0, size, size), { pixelRatio: 1 });
}

gl.setWorkerUrl(workerUrl);
// City-wide orientation for manual selection, street level for a measured point.
const SEOUL_VIEW = { lat: 37.5665, lon: 126.978 };
const CITY_ZOOM = 10;
const STREET_ZOOM = 15;

interface Props {
  position: BinPosition | null;
  markers: MergedDropoff[];
  editing: boolean;
  official: OfficialMarker | null;
  onPick: (point: Point) => void;
}

export default function BinMap({ position, markers, editing, official, onPick }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<gl.Map | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<number>();
  const [content] = useState(() => document.createElement("div"));
  const picked = selected !== undefined ? markers[selected] : undefined;
  const focused = official ?? (!editing && picked ? picked : null);
  const collection = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: markers.map((marker, index) => ({
      type: "Feature" as const,
      properties: { i: index },
      geometry: { type: "Point" as const, coordinates: [marker.lon, marker.lat] as [number, number] },
    })),
  }), [markers]);
  const latest = useRef({ onPick, editing, official });
  useEffect(() => { latest.current = { onPick, editing, official }; });

  useEffect(() => {
    if (!host.current) return;
    try {
      const map = new gl.Map({
        container: host.current,
        style: buildCleanVectorStyle("minimal", "minimal", SEOUL_VIEW.lat, SEOUL_VIEW.lon, 0, "NanumSquareNeo"),
        center: [SEOUL_VIEW.lon, SEOUL_VIEW.lat],
        zoom: CITY_ZOOM,
      });
      mapRef.current = map;
      map.on("error", () => setError(true));
      map.addControl(new gl.NavigationControl({ showCompass: false }));
      return () => {
        mapRef.current = null;
        map.remove();
      };
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const { lon, lat } = position ?? SEOUL_VIEW;
    const accuracy = position && position.source !== "manual" ? position.accuracyMeters : 0;
    map.jumpTo({ center: [lon, lat], zoom: position ? STREET_ZOOM : CITY_ZOOM });
    if (official) {
      map.jumpTo({ center: [official.lon, official.lat], zoom: STREET_ZOOM });
      host.current?.scrollIntoView({ block: "center" });
    }
    const update = () => {
      map.getSource<gl.GeoJSONSource>("walking-halo")?.setData(buildWalkingHaloGeoJson(lat, lon, accuracy));
    };
    if (map.getSource("walking-halo")) update();
    else map.once("style.load", update);
    if (!position) return () => { map.off("style.load", update); };
    const marker = new gl.Marker({ draggable: true }).setLngLat([lon, lat]).addTo(map);
    marker.getElement().title = "기준 위치를 끌어서 옮겨 주세요.";
    marker.on("dragend", () => {
      const point = marker.getLngLat().wrap();
      latest.current.onPick({ lat: point.lat, lon: point.lng });
    });
    return () => {
      map.off("style.load", update);
      marker.remove();
    };
  }, [position, official]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focused) return;
    const popup = new gl.Popup({ closeButton: !official, closeOnClick: !official })
      .setLngLat([focused.lon, focused.lat]).setDOMContent(content).addTo(map);
    const clear = () => setSelected(undefined);
    popup.on("close", clear);
    return () => { popup.off("close", clear); popup.remove(); };
  }, [focused, content, official]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !editing) return;
    const choose = (event: gl.MapMouseEvent) => {
      const point = event.lngLat.wrap();
      latest.current.onPick({ lat: point.lat, lon: point.lng });
    };
    map.on("click", choose);
    return () => { map.off("click", choose); };
  }, [editing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const setup = () => {
      if (map.getSource("dropoffs")) return;
      addBox(map, "bin-box", 16);
      addBox(map, "cluster-box", 36);
      map.addSource("dropoffs", {
        type: "geojson", data: EMPTY, cluster: true, clusterRadius: CLUSTER_RADIUS_PX, clusterMaxZoom: 16,
      });
      map.addLayer({
        id: "dropoff-cluster",
        type: "symbol",
        source: "dropoffs",
        filter: ["has", "point_count"],
        layout: {
          "icon-image": "cluster-box",
          "icon-allow-overlap": true,
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["NanumSquareNeo"],
          "text-size": 12,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#2b2b3a" },
      });
      map.addLayer({
        id: "dropoff-point",
        type: "symbol",
        source: "dropoffs",
        filter: ["!", ["has", "point_count"]],
        layout: { "icon-image": "bin-box", "icon-allow-overlap": true },
      });
      const openPoint = (event: gl.MapLayerMouseEvent) => {
        if (latest.current.editing || latest.current.official) return;
        const index = Number(event.features?.[0]?.properties?.i);
        if (Number.isInteger(index)) setSelected(index);
      };
      const openCluster = (event: gl.MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        const clusterId = Number(feature?.properties?.cluster_id);
        const source = map.getSource<gl.GeoJSONSource>("dropoffs");
        if (!source || !feature || feature.geometry.type !== "Point" || !Number.isInteger(clusterId)) return;
        const center = feature.geometry.coordinates as [number, number];
        void source.getClusterExpansionZoom(clusterId).then(zoom => {
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) map.jumpTo({ center, zoom });
          else map.easeTo({ center, zoom });
        });
      };
      const point = () => { map.getCanvas().style.cursor = "pointer"; };
      const leave = () => { map.getCanvas().style.cursor = ""; };
      for (const id of ["dropoff-cluster", "dropoff-point"]) {
        map.on("mouseenter", id, point);
        map.on("mouseleave", id, leave);
      }
      map.on("click", "dropoff-point", openPoint);
      map.on("click", "dropoff-cluster", openCluster);
    };
    if (map.isStyleLoaded()) setup();
    else map.once("style.load", setup);
    return () => { map.off("style.load", setup); };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const push = () => map.getSource<gl.GeoJSONSource>("dropoffs")?.setData(collection);
    if (map.getSource("dropoffs")) push();
    else map.once("style.load", push);
    return () => { map.off("style.load", push); };
  }, [collection]);

  return <>
    {focused && createPortal(<div className="bin-popup">
      {"count" in focused ? <>
        <strong>{focused.label}</strong>
        <div>{focused.count.toLocaleString("ko-KR")}곳 · {focused.kinds.map(kindLabel).join(" · ")}</div>
        {focused.precision === "station" && <p>{STATION_NOTICE}</p>}
        {focused.precision === "road" && <p>{ROAD_NOTICE}</p>}
      </> : <>
        <BinBadge kind={focused.kind} precision={focused.precision} />
        <div>{focused.title}</div>
        {focused.precision === "station" && <p>{STATION_NOTICE}</p>}
        {focused.precision === "road" && <p>{ROAD_NOTICE}</p>}
      </>}
    </div>, content)}
    {error && <span role="status">지도를 모두 표시하지 못했어요. 역 검색과 목록을 이용해 주세요.</span>}
    <div className="bin-map" aria-label="서울 수거함 지도" ref={host} hidden={error && !mapRef.current} />
  </>;
}
