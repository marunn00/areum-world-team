# 아름다운 세상

**시각화웹개발 수업 · 5조 공동 프로젝트**

아름다운 세상은 사진으로 쓰레기 종류를 판별하고, 지자체 공공데이터로 동네별 배출 일정과 방법을 안내하는 모바일 웹 서비스입니다.

[공통 PRD](./docs/PRD.md) · [기능 및 정책](./docs/PRD.md#4-기능-및-정책) · [QA 리스트](./docs/PRD.md#8-qa-리스트) · [팀 피그마][figma] · [디자인 가이드](./docs/design-guide.html) · [작업 일정][plan]

## 작업 시작 프롬프트

[폴더 구조](#최종-폴더-구조)에서 담당 화면을 확인한 뒤, 아래 프롬프트를 복사해 첫 줄의 두 항목만 바꿔 주세요.

예시　`[담당 화면]` → `홈` · `[기능 ID와 작업 내용]` → `H1 사진으로 품목 판별`

```text
아름다운 세상 프로젝트에서 [담당 화면]의 [기능 ID와 작업 내용]을 구현해 줘.
https://github.com/yeonz03/areum-world 저장소에서 아래 순서로 진행해 줘.

1. README.md의 폴더 구조와 작업 규칙, docs/PRD.md의 해당 기능을 먼저 확인해 줘.
2. 최신 main에서 작업 전용 브랜치를 새로 만들고, 그 브랜치에서만 작업해 줘.
3. docs/design-guide.html을 열어 색상, 글꼴, 버튼과 아이콘 규칙을 적용해 줘.
4. 화면 전용 파일은 proto/screens/ 아래 담당 폴더에 두고,
   공용 이미지, 스타일, 스크립트는 각각 proto/img/, proto/css/, proto/js/를 사용해 줘.
5. PRD를 수정하면 main보다 버전을 올리고 기본 정보의 갱신일과 갱신자를 바꿔 줘.
   변경 이력 맨 아래에 새 버전, 날짜, 내 GitHub 아이디(@아이디), 변경 내용을 한 줄로 남겨 줘.
   기존 이력은 보존하고, 기능이나 정책이 바뀌면 QA 리스트도 함께 수정해 줘.
6. PRD의 QA 리스트로 동작을 확인해 줘. 이번 변경만 커밋하고 작업 브랜치에 푸시해 줘.
7. 반드시 main을 대상으로 Pull Request(PR)를 열어 줘.
   PR에 변경 내용, 확인 방법과 결과를 적고 화면이 바뀌면 캡처를 첨부해 줘.

[중요] main에 직접 푸시하거나 병합하지 마. 자동 병합도 켜지 마.
PR을 열린 상태로 두고 PR 링크를 알려 준 뒤 작업을 마쳐 줘.
```

## 공동 작업 규칙

> **중요**　모든 작업은 새 브랜치에서 진행하고 반드시 PR을 엽니다. `main`에 직접 푸시하거나 병합하지 않습니다.

1. **작업 시작**　최신 `main`에서 작업 단위로 브랜치를 만듭니다. 새 기능은 `feat/화면-기능`, 오류 수정은 `fix/화면-내용`으로 이름을 짓습니다.
2. **파일 수정**　담당 화면 폴더에서 작업합니다. 공통 메뉴, 스타일, 데이터 형식이나 다른 팀원의 파일을 바꿀 때는 먼저 팀에 공유합니다.
3. **커밋 전 확인**　[QA 리스트](./docs/PRD.md#8-qa-리스트)에서 담당 기능을 확인하고, 이번에 수정한 파일만 커밋합니다. `.env`, API 키, 개인정보가 담긴 사진은 올리지 않습니다.
4. **병합 요청**　작업 브랜치를 푸시하고 [PR을 엽니다](https://github.com/yeonz03/areum-world/compare). 대상은 `main`, 비교할 브랜치는 내 작업 브랜치입니다. 변경 내용과 확인 방법을 적고, 화면을 바꿨다면 캡처를 첨부합니다.

### PRD 수정 규칙

**[공통 PRD](./docs/PRD.md)를 한 줄이라도 수정하면 PR마다 버전을 한 번 올립니다.** 문서를 바꾸지 않은 PR은 버전을 올릴 필요가 없습니다.

1. **기본 정보**에서 최신 `main`보다 버전을 높이고(`v0.2` → `v0.3`), 갱신일과 갱신자를 적습니다. 최초 작성자와 작성일은 유지합니다.
2. **[변경 이력](./docs/PRD.md#변경-이력)** 맨 아래에 한 줄을 추가합니다. 갱신자는 PR을 올린 본인의 GitHub 아이디로 적고, 무엇을 어떻게 바꿨는지 남깁니다.
3. **PR 검사**에서 `prd-version`이 통과했는지 확인합니다. 같은 PR을 보완할 때는 새로 추가한 줄만 갱신합니다. 기존 이력은 수정하거나 지우지 않습니다.

변경 이력 작성 예시

```text
| v0.3 | 2026.12.15 | @yeonz03 | H1 사진 판별 실패 시 품목 검색으로 이동하는 동작과 QA 추가 |
```

> **이전 내용으로 복구할 때**　[PRD 기록](https://github.com/yeonz03/areum-world/commits/main/docs/PRD.md)에서 원하는 버전의 파일을 확인합니다. 최신 `main`에서 새 브랜치를 만들고 필요한 내용만 복원합니다. 기존 이력을 남긴 채 버전을 올리고, 복원한 버전과 이유를 적어 PR을 엽니다.

## 최종 폴더 구조

```text
areum-world/
├── proto/
│   ├── screens/
│   │   ├── home/          # 홈
│   │   ├── guide/         # 가이드
│   │   ├── town/          # 우리 동네
│   │   └── settings/      # 설정
│   ├── img/               # 공용 이미지와 아이콘
│   ├── css/               # 공통 스타일
│   └── js/                # 공통 스크립트
├── docs/
│   ├── PRD.md             # 공통 PRD
│   └── design-guide.html  # 디자인 가이드
├── .github/
│   ├── workflows/prd-version.yml  # PR 검사 실행
│   └── scripts/check_prd.py       # PRD 버전과 변경 이력 확인
├── .gitignore
└── README.md
```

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

GitHub에서 **Compare & pull request**를 누르고, `base: main`과 `compare: feat/home-camera`를 확인한 뒤 **Create pull request**를 누릅니다. **PR을 열어 둔 채 링크를 공유하고, 병합은 진행하지 않습니다.**

</details>

[figma]: https://www.figma.com/design/ZBGGmAjF2Zm7IZCGisMgO5/아름다운세상_회의?node-id=7-212
[plan]: https://docs.google.com/spreadsheets/d/1-mV5NrH5fzsXRiab32BsZFbvaN2RWxtjRw2e9Udg_-0/edit?gid=20261223#gid=20261223
