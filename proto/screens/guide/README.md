# 가이드 (AW-02) · G1~G4

| 기능 | 화면 | 핵심 규칙 파일 |
|---|---|---|
| 가이드 첫 화면 | `index.html` | `handoff.js` 홈에서 넘겨받은 품목을 각 화면 링크에 이어 줌 |
| G1 품목별 입체 도감 | `catalog.html` · `catalog.js` | `scene-mesh.js` · `shape-kind.js` 3D 모형 |
| G2 3D 포장 분리 연습 | `practice.html` · `practice.js` | `practice-logic.js` 지금 할 동작·다음 단계, 기록 저장 안 함 |
| G3 수거통과 배출 방법 | `disposal.html` · `disposal.js` | `bin-guide.js` 수거통 → 분리 순서 → 주의점 |
| G4 공식 규칙과 기준일 | `rules.html` · `rules.js` | `regions.js` 기본 지역 읽기·규칙 보기, `rules-data.js` 지역 데이터 |

- 품목 데이터(`examples.js`)는 **시연용 예시**입니다.
- 지역 데이터는 `seoul-data.js`에 서울 구청 공식 안내(2026-12-17 확인)를 옮겼습니다. 25개 구를 모두 채웠습니다. 종로·구로는 같은 동 안에서도 요일이 갈려 동 대신 요일 구역으로 고릅니다. 출처는 `../data-notes/seoul-sources.md`. 테스트용 가상 지역은 `rules-data.js`의 `SAMPLE_REGIONS`.
- 홈·설정과 주고받는 형식은 PRD [6.2 화면 간 전달 형식](../../../docs/PRD.md#62-화면-간-전달-형식-프로토타입)에 있습니다.
- `base.css`(디자인 가이드 토큰·공통 부품)와 `sprites.js`(로고·수거통 그림)는 지금은 가이드만 씁니다. 다른 화면과 같이 쓰기로 팀이 정하면 `proto/css/`, `proto/js/`로 옮깁니다.

## 실행

ES 모듈이라 파일을 더블클릭하면 열리지 않습니다. 저장소 맨 위 폴더에서 아래처럼 띄운 뒤 `http://localhost:5173/proto/screens/guide/`를 엽니다.

```bash
python3 -m http.server 5173
```

홈에서 들어오는 경우 예: `catalog.html?item=투명 페트병&part=label&from=home`

## 테스트

```bash
cd proto/screens/guide && node --test 'tests/*.test.js'
```

## 화면

| 첫 화면 | G1 | G2 | G3 | G4 |
|---|---|---|---|---|
| ![](screenshots/01-hub-from-home.png) | ![](screenshots/02-g1-from-home.png) | ![](screenshots/03-g2-next-step.png) | ![](screenshots/04-g3-from-home.png) | ![](screenshots/06-g4-home-region.jpg) |
