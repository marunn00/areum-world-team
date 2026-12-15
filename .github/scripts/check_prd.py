"""PR에서 공통 PRD를 바꿀 때만 버전과 변경 이력을 검사한다."""

import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path


PRD = Path("docs/PRD.md")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def table(document, heading, columns):
    """지정한 제목 바로 아래의 Markdown 표만 읽는다."""
    lines = document.splitlines()
    require(lines.count(heading) == 1, f"'{heading}' 제목을 한 번만 사용하세요.")
    rows = []
    for line in lines[lines.index(heading) + 1:]:
        if not line.strip() and not rows:
            continue
        if not line.startswith("|"):
            break
        cells = [part.strip() for part in line[1:-1].split("|")]
        require(line.endswith("|") and len(cells) == len(columns), f"'{heading}' 표의 열 수를 확인하세요.")
        rows.append(cells)
    require(len(rows) >= 3 and rows[0] == columns and
            all(re.fullmatch(r":?-{3,}:?", c) for c in rows[1]), f"'{heading}' 표 형식을 확인하세요.")
    return rows[2:]


def info(document):
    rows = table(document, "## 0. 기본 정보", ["항목", "내용"])
    fields = dict(rows)
    require(len(rows) == len(fields), "기본 정보에 중복된 항목이 있습니다.")
    fields["버전"] = fields.get("버전", "").split("·", 1)[0].strip()
    return fields


def version(value):
    require(re.fullmatch(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", value), "버전은 v0.3처럼 v숫자.숫자로 적으세요.")
    return tuple(map(int, value[1:].split(".")))


def history(document):
    return table(document, "### 변경 이력", ["버전", "갱신일", "갱신자", "변경 내용"])


def validate(base, current, author):
    if base == current:
        return "공통 PRD 변경 없음"

    old, new = info(base), info(current)
    require(version(new["버전"]) > version(old["버전"]), "기본 정보의 버전을 main보다 높이세요.")
    require(all(new.get(k) == old.get(k) for k in ("작성자", "작성일")), "최초 작성자와 작성일은 유지하세요.")

    # 변경 이력 표를 처음 도입하는 PR에서만 최초본을 이력으로 옮긴다.
    if old["버전"] == "v0.1" and "### 변경 이력" not in base:
        before = [["v0.1", old["갱신일"], "@" + old["작성자"], "공통 PRD 최초 작성"]]
    else:
        before = history(base)
    after = history(current)
    require(after[:-1] == before, "기존 변경 이력을 유지하고 맨 아래에 새 버전 한 줄만 추가하세요.")
    number, date, updater, summary = after[-1]
    require([number, date, updater] == [new.get(k) for k in ("버전", "갱신일", "갱신자")],
            "기본 정보와 새 변경 이력의 버전, 갱신일, 갱신자를 일치시키세요.")
    require(updater.lower() == "@" + author.lower(), "갱신자에는 PR 작성자의 GitHub 아이디를 @아이디로 적으세요.")
    try:
        day = datetime.strptime(date, "%Y.%m.%d").date()
    except ValueError:
        raise ValueError("갱신일에 유효한 날짜를 YYYY.MM.DD 형식으로 적으세요.") from None
    today = datetime.now(timezone(timedelta(hours=9))).date()
    require(day.strftime("%Y.%m.%d") == date and old["갱신일"] <= date and day <= today,
            "갱신일은 이전 갱신일부터 오늘(한국 시간) 사이의 YYYY.MM.DD 날짜여야 합니다.")
    require(re.search(r"[가-힣a-zA-Z]", summary) and summary.lower() not in
            {"todo", "tbd", "n/a", "미정", "수정", "변경", "변경 내용"}, "무엇을 어떻게 바꿨는지 적으세요.")
    return f"공통 PRD {old['버전']} → {number} 변경 이력 확인 완료"


if __name__ == "__main__":
    base_ref, pr_author = sys.argv[1:]
    try:
        original = subprocess.check_output(["git", "show", f"{base_ref}:{PRD}"]).decode()
        require(PRD.is_file() and not PRD.is_symlink(), "공통 PRD 파일을 삭제하거나 이동할 수 없습니다.")
        print(validate(original, PRD.read_bytes().decode("utf-8"), pr_author))
    except ValueError as error:
        sys.exit(f"::error file={PRD}::{error}")
