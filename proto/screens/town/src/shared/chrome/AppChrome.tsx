import React from "react";
import { gridRuns, ICON_GRIDS, LOGO_RECTS, type IconName } from "./dotArt";

const DotIcon: React.FC<{ name: IconName }> = ({ name }) => {
  const rows = ICON_GRIDS[name];
  return (
    <svg
      viewBox={`0 0 ${rows[0].length} ${rows.length}`}
      width={rows[0].length * 2}
      height={rows.length * 2}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {gridRuns(rows).map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1.02} fill="currentColor" />
      ))}
    </svg>
  );
};

export const AppLogo: React.FC = () => (
  <svg className="logo" viewBox="0 0 12 12" width={30} height={30} shapeRendering="crispEdges" aria-hidden="true">
    {LOGO_RECTS.map(([x, y, w, fill]) => (
      <rect key={`${x}-${y}`} x={x} y={y} width={w} height={1.02} fill={fill} />
    ))}
  </svg>
);

const TABS: ReadonlyArray<{ label: string; href: string; icon: IconName; current?: boolean }> = [
  { label: "홈", href: "../../home/", icon: "cam" },
  { label: "가이드", href: "../../guide/", icon: "book" },
  { label: "우리 동네", href: "./", icon: "house", current: true },
  { label: "설정", href: "../../settings/", icon: "gear" },
];

export const TabBar: React.FC = () => (
  <nav className="tabbar" aria-label="메뉴">
    {TABS.map((t) => (
      <a key={t.label} href={t.href} className={t.current ? "on" : undefined} aria-current={t.current ? "page" : undefined}>
        <DotIcon name={t.icon} />
        {t.label}
      </a>
    ))}
  </nav>
);
