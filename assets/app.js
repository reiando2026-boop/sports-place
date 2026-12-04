// 画面の表示
(function () {
  const L = window.Logic;
  const app = document.getElementById("app");
  const WEEKDAYS = "日月火水木金土";
  let db = null;

  const state = {
    dateMode: "week", date: L.toKey(new Date()), from: "", to: "", weekdayOnly: false,
    ward: "", sport: "", statuses: ["available", "lottery"], realOnly: false,
  };
  const realInfo = (facilityId) => db.realAvailability.facilities[facilityId];
  // 実データがある施設は、サンプルの枠を使わない
  const allSlots = () => [
    ...db.realAvailability.slots,
    ...db.availability.slots.filter((s) => !realInfo(s.facilityId)),
  ];
  const realNotice = () => Object.entries(db.realAvailability.facilities).map(([id, info]) => {
    const name = db.facilities.items.find((f) => f.id === id)?.name || id;
    return `<p class="notice notice-real"><strong>${esc(name)}</strong>は、${fmtUpdated(info.fetchedAt)}に予約システムから読み取った実データです（${fmtDate(info.from)}〜${fmtDate(info.to)}分）。自動更新はしていないため、今の状況は変わっている可能性があります。</p>`;
  }).join("");
  const guideState = { ward: "" };
  const privateState = { ward: "", sport: "" };

  // ---------- 小道具 ----------
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^(https?:|mailto:)/i.test(u || "") ? u : "");
  const link = (url, text, cls = "") => {
    if (!safeUrl(url)) return "";
    const external = url.startsWith("mailto:") ? "" : ' target="_blank" rel="noopener noreferrer"';
    return `<a class="${cls}" href="${esc(url)}"${external}>${esc(text)}</a>`;
  };
  const linkify = (text) => esc(text).replace(/https:\/\/[\w\-./%?=&#;]+/g,
    (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">参考ページ</a>`);
  const fmtDate = (key) => {
    const d = L.fromKey(key);
    return `${d.getMonth() + 1}月${d.getDate()}日（${WEEKDAYS[d.getDay()]}）`;
  };
  const fmtUpdated = (iso) => {
    const d = new Date(iso);
    if (!iso || isNaN(d)) return "不明";
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const mapLink = (name, address) =>
    link(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${address || ""}`.trim())}`, "地図で見る");
  const unverified = (v) => (v ? "" : '<span class="badge badge-warn">要確認</span>');
  const options = (list, selected, emptyLabel) =>
    (emptyLabel ? `<option value="">${esc(emptyLabel)}</option>` : "") +
    list.map((v) => `<option value="${esc(v)}"${v === selected ? " selected" : ""}>${esc(v)}</option>`).join("");
  const unique = (list) => [...new Set(list.filter(Boolean))];
  const back = (href, text) => `<p class="back"><a href="${href}">← ${text}</a></p>`;
  const sources = (list) => {
    const items = (list || []).filter((u) => safeUrl(u));
    if (!items.length) return "";
    return `<p class="sources">出典：${items.map((u, i) => link(u, `公式情報${i + 1}`)).join(" ")}</p>`;
  };

  // ---------- トップ ----------
  function renderTop() {
    app.innerHTML = `
      <section class="hero">
        <h1>今週、体を動かせる場所は<br>どこが空いている？</h1>
        <p>区をまたいで、団体スポーツができる場所を探せます。</p>
        <p class="question">施設予約のアカウント（団体登録）を持っていますか？</p>
        <div class="choices">
          <a class="choice choice-primary" href="#/search"><strong>持っている</strong><span>空いている公共施設を日時から探す</span></a>
          <a class="choice" href="#/start"><strong>持っていない</strong><span>登録の方法を知る／すぐ使える場所を探す</span></a>
        </div>
      </section>`;
  }

  function renderStart() {
    app.innerHTML = `
      ${back("#/", "最初の画面へ")}
      <h1>アカウントがなくても大丈夫</h1>
      <div class="choices">
        <a class="choice choice-primary" href="#/guide"><strong>使えるようになるまでガイド</strong><span>区・施設ごとの団体登録の条件、必要書類、申込先</span></a>
        <a class="choice" href="#/private"><strong>今すぐ使える有料施設</strong><span>団体登録なしで、お金を払えば使える民間施設</span></a>
      </div>`;
  }

  // ---------- 空き検索 ----------
  function renderSearch() {
    const wards = unique(db.facilities.items.map((f) => f.ward));
    const times = Array.from({ length: 15 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`);
    app.innerHTML = `
      ${back("#/", "最初の画面へ")}
      <h1>空き検索</h1>
      ${realNotice()}
      ${db.availability.isSample ? '<p class="notice">「サンプル」と表示した施設の空き状況は<strong>サンプルデータ</strong>で、実際の空きではありません。</p>' : ""}
      <p class="updated">実データ以外の空き状況の最終更新：${fmtUpdated(db.availability.updatedAt)}</p>
      <form id="filters" class="filters">
        <fieldset>
          <legend>日付</legend>
          <label class="inline"><input type="radio" name="dateMode" value="week"> 今週（今日から7日間）</label>
          <label class="inline"><input type="radio" name="dateMode" value="date"> 日付を指定</label>
          <input type="date" name="date" min="${L.toKey(new Date())}" aria-label="指定する日付">
        </fieldset>
        <fieldset>
          <legend>時間帯</legend>
          <div class="row">
            <select name="from" aria-label="開始時刻">${options(times, state.from, "指定なし")}</select>
            <span>〜</span>
            <select name="to" aria-label="終了時刻">${options(times, state.to, "指定なし")}</select>
          </div>
          <label class="inline"><input type="checkbox" name="weekdayOnly"> 月〜金だけ</label>
          <button type="button" class="chip" id="weeknight">平日夜 18:00〜20:00</button>
          <button type="button" class="chip" id="cleartime">時間の指定を解除</button>
        </fieldset>
        <div class="row two">
          <label>区<select name="ward">${options(wards, state.ward, "すべての区")}</select></label>
          <label>何をしたいか<select name="sport">${options([...L.MAIN_SPORTS, L.OTHER], state.sport, "指定なし")}</select></label>
        </div>
        <fieldset>
          <legend>空き状況</legend>
          ${Object.entries(L.STATUS).map(([k, s]) => `<label class="inline"><input type="checkbox" name="status" value="${k}"> ${s.label}</label>`).join("")}
        </fieldset>
        <label class="inline"><input type="checkbox" name="realOnly"> 実データの施設だけ表示</label>
      </form>
      <div id="results" aria-live="polite"></div>`;

    const form = document.getElementById("filters");
    const sync = () => {
      form.dateMode.value = state.dateMode;
      form.date.value = state.date;
      form.from.value = state.from;
      form.to.value = state.to;
      form.weekdayOnly.checked = state.weekdayOnly;
      form.realOnly.checked = state.realOnly;
      form.querySelectorAll('[name="status"]').forEach((c) => (c.checked = state.statuses.includes(c.value)));
    };
    sync();
    form.addEventListener("submit", (e) => e.preventDefault());
    form.addEventListener("change", (e) => {
      if (e.target.name === "date") form.dateMode.value = "date";
      Object.assign(state, {
        dateMode: form.dateMode.value, date: form.date.value, from: form.from.value, to: form.to.value,
        weekdayOnly: form.weekdayOnly.checked, ward: form.ward.value, sport: form.sport.value, realOnly: form.realOnly.checked,
        statuses: [...form.querySelectorAll('[name="status"]:checked')].map((c) => c.value),
      });
      renderResults();
    });
    document.getElementById("weeknight").addEventListener("click", () => {
      Object.assign(state, { from: "18:00", to: "20:00", weekdayOnly: true });
      sync(); renderResults();
    });
    document.getElementById("cleartime").addEventListener("click", () => {
      Object.assign(state, { from: "", to: "", weekdayOnly: false });
      sync(); renderResults();
    });
    renderResults();
  }

  function consultBox(space) {
    const c = space.consultation;
    if (!c || !c.possible) return "";
    const contact = c.contact || {};
    const cases = c.cases || [];
    return `
      <details class="consult">
        <summary><span class="badge badge-consult">相談の余地あり</span> 相談窓口と事例を見る</summary>
        <p>公式の利用種目にない使い方は、相談しても認められるとは限りません。</p>
        <p><strong>相談窓口：</strong>${esc(contact.department || "未確認")}
          ${contact.phone ? `<br>電話：${esc(contact.phone)}` : ""}
          ${safeUrl(contact.url) ? `<br>${link(contact.url, "窓口の案内ページ")}` : ""}</p>
        ${c.memo ? `<p><strong>メモ：</strong>${linkify(c.memo)}</p>` : ""}
        <p><strong>交渉・要望で使えるようになった事例${cases.some((x) => x.otherPlace) ? "（ほかの場所の例を含む）" : ""}</strong></p>
        ${cases.length
          ? `<ul>${cases.map((x) => `<li>${x.otherPlace ? `【参考：${esc(x.place)}】` : ""}${esc(x.summary)} ${link(x.sourceUrl, "出典")}</li>`).join("")}</ul>`
          : "<p>事例はまだありません。</p>"}
      </details>`;
  }

  function resultCard(r) {
    const f = r.facility;
    return `
      <article class="card">
        <div class="card-head">
          <span class="status status-${r.slot.status}">${L.STATUS[r.slot.status].label}</span>
          <span class="time">${esc(r.slot.start)}〜${esc(r.slot.end)}</span>
          <span class="ward">${esc(f.ward)}</span>
          ${realInfo(f.id) ? '<span class="badge badge-real">実データ</span>' : db.availability.isSample ? '<span class="badge badge-warn">サンプル</span>' : ""}
        </div>
        ${realInfo(f.id) ? `<p class="updated">空き状況：${fmtUpdated(realInfo(f.id).fetchedAt)}時点。出典：${link(realInfo(f.id).sourceUrl, realInfo(f.id).sourceName)}（画面の内容を読み取り、編集して掲載）</p>` : ""}
        <h3>${esc(f.name)}</h3>
        <p class="space">${esc(r.space.name)} ${unverified(f.verified)}</p>
        <p class="sports">利用種目：${r.space.sports.length ? esc(r.space.sports.join("、")) : "未確認"}</p>
        ${r.reason ? `<p class="reason">${esc(r.reason)}</p>` : ""}
        ${f.note ? `<p class="note">${esc(f.note)}</p>` : ""}
        ${consultBox(r.space)}
        <p class="links">
          ${link(f.reservationUrl, f.linkLabel || "予約ページへ", "button")}
          ${f.guideId ? `<a href="#/guide/${esc(f.guideId)}">必要な団体登録</a>` : ""}
          ${mapLink(f.name, f.address)}
        </p>
        <p class="updated">施設情報の最終更新：${fmtUpdated(f.updatedAt)}</p>
      </article>`;
  }

  function grouped(list) {
    return unique(list.map((r) => r.slot.date)).map((date) =>
      `<h2 class="date">${fmtDate(date)}</h2><div class="cards">${list.filter((r) => r.slot.date === date).map(resultCard).join("")}</div>`
    ).join("");
  }

  function renderResults() {
    const box = document.getElementById("results");
    const today = L.toKey(new Date());
    const slots = allSlots().filter((s) => !state.realOnly || realInfo(s.facilityId));
    if (!allSlots().some((s) => s.date >= today)) {
      box.innerHTML = '<p class="notice">空き状況のデータが古くなっています。データを更新してください。</p>';
      return;
    }
    if (state.from && state.to && state.from >= state.to) {
      box.innerHTML = '<p class="notice">終了時刻は開始時刻より後にしてください。</p>';
      return;
    }
    if (state.dateMode === "date" && !state.date) {
      box.innerHTML = '<p class="notice">日付を選んでください。</p>';
      return;
    }
    const r = L.search(db.facilities.items, slots, { ...state, today });
    let html = `<p class="count">${r.official.length}件見つかりました</p>`;
    html += r.official.length
      ? grouped(r.official)
      : '<p class="empty">条件に合う枠がありません。時間帯や区を広げるか、<a href="#/private">民間の有料施設</a>も確認してみてください。</p>';
    if (r.consult.length) {
      html += `
        <details class="consult-list"${r.official.length ? "" : " open"}>
          <summary>相談すれば使える可能性がある場所（${r.consult.length}件）</summary>
          <p>公式の利用種目に載っていないか、種目を確認できていない場所です。予約の前に、各施設の相談窓口に確認してください。</p>
          ${grouped(r.consult)}
        </details>`;
    }
    box.innerHTML = html;
  }

  // ---------- ガイド ----------
  function contactButton() {
    const url = safeUrl(window.APP_CONFIG.contactUrl);
    return url
      ? link(url, "登録・申請の代行を相談する", "button button-accent")
      : '<button type="button" class="button button-accent" disabled>登録・申請の代行を相談する</button><span class="updated">（問い合わせ先は準備中です）</span>';
  }

  const bullets = (list) => (list && list.length ? `<ul>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<p>未確認</p>");

  function renderGuide(id) {
    if (id) guideState.ward = "";
    const wards = unique(db.guides.items.map((g) => g.ward));
    app.innerHTML = `
      ${back("#/start", "戻る")}
      <h1>使えるようになるまでガイド</h1>
      <p>自分で手続きする人は、このガイドを見て無料で進められます。条件は変わることがあるため、申込前に必ず公式ページで確認してください。</p>
      <div class="support">
        <p><strong>手続きが大変な方へ</strong><br>団体登録から申請・承認までの代行、行政や学校との相談・交渉の支援は有料でお手伝いします。</p>
        <p>${contactButton()}</p>
      </div>
      <label class="solo">区で絞り込む<select id="gward">${options(wards, guideState.ward, "すべての区")}</select></label>
      <div id="glist"></div>`;
    const draw = () => {
      document.getElementById("glist").innerHTML = db.guides.items
        .filter((g) => !guideState.ward || g.ward === guideState.ward)
        .map((g) => {
          const used = db.facilities.items.filter((f) => f.guideId === g.id).map((f) => f.name);
          return `
          <details class="card guide" id="guide-${esc(g.id)}"${g.id === id ? " open" : ""}>
            <summary><span class="ward">${esc(g.ward)}</span> <strong>${esc(g.title)}</strong> ${unverified(g.verified)}</summary>
            ${used.length ? `<p class="sports">対象施設：${esc(used.join("、"))}</p>` : ""}
            <h3>登録の条件</h3>${bullets(g.conditions)}
            <h3>在住・在勤などの要件</h3><p>${esc(g.residency || "未確認")}</p>
            <h3>必要書類</h3>${bullets(g.documents)}
            <h3>申込の流れ</h3>${bullets(g.steps)}
            ${g.fee ? `<h3>料金・抽選</h3><p>${esc(g.fee)}</p>` : ""}
            <h3>問い合わせ先</h3><p>${esc(g.contact || "未確認")}</p>
            <p class="links">${link(g.applyUrl, "申込先・案内ページ", "button")}</p>
            ${sources(g.sourceUrls)}
            <p class="updated">最終更新：${fmtUpdated(g.updatedAt)}</p>
          </details>`;
        }).join("") || "<p>該当するガイドがありません。</p>";
    };
    document.getElementById("gward").addEventListener("change", (e) => { guideState.ward = e.target.value; draw(); });
    draw();
    if (id) document.getElementById(`guide-${id}`)?.scrollIntoView();
  }

  // ---------- 民間の有料施設 ----------
  function renderPrivate() {
    const items = db.private.items;
    app.innerHTML = `
      ${back("#/start", "戻る")}
      <h1>今すぐ使える有料施設</h1>
      <p>団体登録なしで利用できる民間施設の例です。料金と利用条件は予約ページで確認してください。</p>
      <div class="row two">
        <label>区<select id="pward">${options(unique(items.map((p) => p.ward)), privateState.ward, "すべての区")}</select></label>
        <label>種目<select id="psport">${options(unique(items.flatMap((p) => p.sports)), privateState.sport, "指定なし")}</select></label>
      </div>
      <div id="plist" class="cards" aria-live="polite"></div>`;
    const draw = () => {
      document.getElementById("plist").innerHTML = items
        .filter((p) => (!privateState.ward || p.ward === privateState.ward) && (!privateState.sport || p.sports.includes(privateState.sport)))
        .map((p) => `
          <article class="card">
            <div class="card-head"><span class="ward">${esc(p.ward)}</span> ${unverified(p.verified)}</div>
            <h3>${esc(p.name)}</h3>
            <p class="space">${esc(p.address || "所在地は未確認")}</p>
            <p class="sports">種目：${esc(p.sports.join("、") || "未確認")}</p>
            <p><strong>料金の目安：</strong>${esc(p.priceGuide || "未確認")}</p>
            ${p.note ? `<p class="note">${esc(p.note)}</p>` : ""}
            <p class="links">${link(p.reservationUrl, "予約ページへ", "button")} ${mapLink(p.name, p.address)}</p>
            ${sources(p.sourceUrls)}
            <p class="updated">最終更新：${fmtUpdated(p.updatedAt)}</p>
          </article>`).join("") || "<p>条件に合う施設がありません。</p>";
    };
    document.getElementById("pward").addEventListener("change", (e) => { privateState.ward = e.target.value; draw(); });
    document.getElementById("psport").addEventListener("change", (e) => { privateState.sport = e.target.value; draw(); });
    draw();
  }

  // ---------- 画面の切り替え ----------
  function route() {
    const [, page, id] = location.hash.split("/");
    window.scrollTo(0, 0);
    if (page === "search") renderSearch();
    else if (page === "start") renderStart();
    else if (page === "guide") renderGuide(id);
    else if (page === "private") renderPrivate();
    else renderTop();
  }

  async function load() {
    const entries = await Promise.all(Object.entries(window.APP_CONFIG.data).map(async ([key, url]) => {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`${url}（${res.status}）`);
      return [key, await res.json()];
    }));
    db = Object.fromEntries(entries);
    window.addEventListener("hashchange", route);
    route();
  }

  load().catch((err) => {
    app.innerHTML = `<p class="notice">データを読み込めませんでした。READMEの「起動手順」のとおりに起動してください。<br><small>${esc(err.message)}</small></p>`;
  });
})();
