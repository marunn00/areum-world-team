# 아름다운 세상

**시각화웹개발 수업 · 5조 공동 프로젝트**

아름다운 세상은 사진으로 쓰레기 종류를 판별하고, 지자체 공공데이터로 동네별 배출 일정과 방법을 안내하는 모바일 웹 서비스입니다.

[공통 PRD](./docs/PRD.md) · [기능 및 정책](./docs/PRD.md#4-기능-및-정책) · [QA 리스트](./docs/PRD.md#8-qa-리스트) · [팀 피그마][figma] · [디자인 가이드](./docs/design-guide.html) · [작업 일정][plan]

## 공동 작업 규칙

> **화면 작업은 반드시 새 브랜치에서 시작합니다.** `main`에 직접 푸시하지 않고, Pull Request(PR)로 병합을 요청합니다.

1. **작업 시작**　최신 `main`에서 작업 단위로 브랜치를 만듭니다. 새 기능은 `feat/화면-기능`, 오류 수정은 `fix/화면-내용`으로 이름을 짓습니다.
2. **파일 수정**　담당 화면 폴더에서 작업합니다. 공통 메뉴, 스타일, 데이터 형식이나 다른 팀원의 파일을 바꿀 때는 먼저 팀에 공유합니다.
3. **커밋 전 확인**　[QA 리스트](./docs/PRD.md#8-qa-리스트)에서 담당 기능을 확인하고, 이번에 수정한 파일만 커밋합니다. `.env`, API 키, 개인정보가 담긴 사진은 올리지 않습니다.
4. **병합 요청**　작업 브랜치를 푸시하고 [PR을 엽니다](https://github.com/yeonz03/areum-world/compare). 대상은 `main`, 비교할 브랜치는 내 작업 브랜치입니다. 변경 내용과 확인 방법을 적고, 화면을 바꿨다면 캡처를 첨부합니다.

## 화면별 작업 경로

[proto/](./proto/)에는 시제품을, [docs/](./docs/)에는 공통 PRD와 디자인 가이드를 보관합니다. 화면별 HTML과 해당 화면에서만 쓰는 파일은 아래 담당 폴더에 넣습니다.

| 화면 | 작업 폴더 | 브랜치 예시 | 기능 명세 |
|---|---|---|---|
| 홈 | [`proto/screens/home/`](./proto/screens/home/) | `feat/home-camera` | [H1~H7](./docs/PRD.md#41-홈--7개) |
| 가이드 | [`proto/screens/guide/`](./proto/screens/guide/) | `feat/guide-catalog` | [G1~G4](./docs/PRD.md#42-가이드--4개) |
| 우리 동네 | [`proto/screens/town/`](./proto/screens/town/) | `feat/town-map` | [T1~T4](./docs/PRD.md#43-우리-동네게임--4개) |
| 설정 | [`proto/screens/settings/`](./proto/screens/settings/) | `feat/settings-region` | [S1~S2](./docs/PRD.md#44-설정--2개) |

## 공용 파일과 문서

| 폴더 | 용도 |
|---|---|
| [proto/img/](./proto/img/) | 공용 이미지와 아이콘 |
| [proto/css/](./proto/css/) | 색상, 글꼴, 버튼 등 공통 스타일 |
| [proto/js/](./proto/js/) | 메뉴 이동 등 여러 화면에서 함께 쓰는 JavaScript |
| [docs/](./docs/) | [공통 PRD](./docs/PRD.md)와 [디자인 가이드](./docs/design-guide.html) |

기능이 바뀌면 같은 PR에서 [기능 및 정책](./docs/PRD.md#4-기능-및-정책)과 [QA 리스트](./docs/PRD.md#8-qa-리스트)를 함께 수정합니다.

<details>
<summary>처음 작업하는 팀원을 위한 Git 명령어 · 홈 화면 예시</summary>

처음 한 번만 저장소를 내려받습니다. 이미 내려받았다면 저장소 폴더에서 다음 단계로 넘어갑니다.

```bash
git clone https://github.com/yeonz03/areum-world.git
cd areum-world
```

**작업 전**에 아래 예시의 브랜치 이름을 본인 작업에 맞게 바꿉니다.

```bash
git switch main
git pull --ff-only origin main
git switch -c feat/home-camera
```

**작업 후**에는 본인 작업 폴더를 지정하고 커밋할 파일 목록을 확인합니다.

```bash
git add -- proto/screens/home/
git diff --cached --stat
```

목록에 이번 작업 파일만 있다면 커밋하고 푸시합니다.

```bash
git commit -m "[홈] 사진 판별 화면 추가"
git push -u origin HEAD
```

GitHub에서 **Compare & pull request**를 누르고, `base: main`과 `compare: feat/home-camera`를 확인한 뒤 **Create pull request**를 누릅니다.

</details>

[figma]: https://www.figma.com/design/ZBGGmAjF2Zm7IZCGisMgO5/아름다운세상_회의?node-id=7-212
[plan]: https://docs.google.com/spreadsheets/d/1-mV5NrH5fzsXRiab32BsZFbvaN2RWxtjRw2e9Udg_-0/edit?gid=20261223#gid=20261223
