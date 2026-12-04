#!/usr/bin/env python3
"""空き状況のサンプルデータ（data/availability.json）を作り直します。

使い方（アプリのフォルダで実行）:
    python3 scripts/make_sample_availability.py

今日から60日分を作ります。実際の空き状況ではありません。
巡回結果を入れた data/availability.json は上書きされるので注意してください。
"""
import json
import random
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
DAYS = 60
JST = timezone(timedelta(hours=9))


def times_for(space, day):
    """施設マスタの sampleTimes（サンプル用の時間枠）を使います。祝日は考慮しません。"""
    default = {"weekday": [["18:00", "20:00"]], "weekend": [["09:00", "12:00"], ["13:00", "17:00"]]}
    return space.get("sampleTimes", default)["weekend" if day.weekday() >= 5 else "weekday"]


def main():
    facilities = json.loads((DATA / "facilities.json").read_text(encoding="utf-8"))["items"]
    real_path = DATA / "availability-real.json"
    real = json.loads(real_path.read_text(encoding="utf-8"))["facilities"] if real_path.exists() else {}
    facilities = [f for f in facilities if f["id"] not in real]  # 実データがある施設は作らない
    today = date.today()
    slots = []
    for offset in range(DAYS):
        day = today + timedelta(days=offset)
        for facility in facilities:
            for space in facility["spaces"]:
                for start, end in times_for(space, day):
                    # 同じ日・同じ場所なら何度実行しても同じ結果になるようにする
                    rng = random.Random(f"{facility['id']}/{space['id']}/{day}/{start}")
                    status = rng.choices(["available", "lottery", "full"], weights=[3, 2, 5])[0]
                    if status == "lottery" and offset < 14:
                        status = "full"  # 直近の日付は抽選が終わっている想定
                    slots.append({
                        "facilityId": facility["id"], "spaceId": space["id"],
                        "date": day.isoformat(), "start": start, "end": end, "status": status,
                    })
    result = {"updatedAt": datetime.now(JST).isoformat(timespec="seconds"), "isSample": True, "slots": slots}
    lines = ",\n".join("    " + json.dumps(s, ensure_ascii=False) for s in slots)
    text = (f'{{\n  "updatedAt": "{result["updatedAt"]}",\n  "isSample": true,\n'
            f'  "slots": [\n{lines}\n  ]\n}}\n')
    json.loads(text)  # 書き出す前に形式を確認
    (DATA / "availability.json").write_text(text, encoding="utf-8")
    print(f"{len(slots)}件のサンプル空き状況を作りました。")


if __name__ == "__main__":
    main()
