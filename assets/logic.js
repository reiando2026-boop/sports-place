// 絞り込みの処理（画面表示とは分けています）
(function (root) {
  const MAIN_SPORTS = ["フットサル", "バスケットボール", "バドミントン", "バレーボール", "野球"];
  const OTHER = "その他";
  // 公式の種目名のうち、上の種目として扱うもの
  const ALIASES = { 軟式野球: "野球", 少年野球: "野球" };
  const STATUS = {
    available: { label: "空き", order: 0 },
    lottery: { label: "抽選受付中", order: 1 },
    full: { label: "満", order: 2 },
  };

  const pad = (n) => String(n).padStart(2, "0");
  const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (key) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const isWeekend = (key) => [0, 6].includes(fromKey(key).getDay());

  // 場所と「何をしたいか」の相性。
  // "official" = 公式の利用種目に合う / "consult" = 相談の余地あり / null = 対象外
  function matchSport(space, sport) {
    const consult = Boolean(space.consultation && space.consultation.possible);
    if (!sport) return { type: "official" };
    const unknown = space.sports.length ? undefined : "利用種目は未確認です";
    if (sport === OTHER) {
      const extras = space.sports.filter((s) => !MAIN_SPORTS.includes(ALIASES[s] || s));
      if (space.multiPurpose) return { type: "official", reason: "多目的の枠：管理上支障がないと認められる利用ができる可能性" };
      if (extras.length) return { type: "official", reason: `ほかの利用種目：${extras.join("、")}` };
      return consult ? { type: "consult", reason: unknown } : null;
    }
    if (space.sports.includes(sport)) return { type: "official" };
    const alias = space.sports.filter((s) => ALIASES[s] === sport);
    if (alias.length) return { type: "official", reason: `公式の種目名：${alias.join("、")}` };
    // 公式に「利用できない」と案内されている種目は出さない
    if ((space.excluded || []).includes(sport)) return null;
    return consult ? { type: "consult", reason: unknown } : null;
  }

  // f: { today, dateMode: "week"|"date", date, from, to, weekdayOnly, ward, sport, statuses: [] }
  function search(facilities, slots, f) {
    const spaces = new Map();
    for (const fac of facilities) {
      for (const sp of fac.spaces) spaces.set(`${fac.id}/${sp.id}`, { facility: fac, space: sp });
    }
    const today = f.today;
    const weekEnd = toKey(addDays(fromKey(today), 6));
    const results = { official: [], consult: [] };

    for (const slot of slots) {
      if (slot.date < today) continue;
      if (f.dateMode === "date" ? slot.date !== f.date : slot.date > weekEnd) continue;
      if (f.weekdayOnly && isWeekend(slot.date)) continue;
      // 指定した時間帯と少しでも重なる枠を表示する
      if (f.from && slot.end <= f.from) continue;
      if (f.to && slot.start >= f.to) continue;
      if (!f.statuses.includes(slot.status)) continue;
      const hit = spaces.get(`${slot.facilityId}/${slot.spaceId}`);
      if (!hit) continue;
      if (f.ward && hit.facility.ward !== f.ward) continue;
      const match = matchSport(hit.space, f.sport);
      if (!match) continue;
      results[match.type].push({ slot, facility: hit.facility, space: hit.space, reason: match.reason });
    }

    const compare = (a, b) =>
      a.slot.date.localeCompare(b.slot.date) ||
      STATUS[a.slot.status].order - STATUS[b.slot.status].order ||
      a.slot.start.localeCompare(b.slot.start) ||
      a.facility.name.localeCompare(b.facility.name, "ja");
    results.official.sort(compare);
    results.consult.sort(compare);
    return results;
  }

  const api = { MAIN_SPORTS, OTHER, STATUS, toKey, fromKey, addDays, isWeekend, matchSport, search };
  if (typeof module !== "undefined") module.exports = api;
  else root.Logic = api;
})(this);
