// アプリの設定。ここだけ書き換えれば反映されます。
window.APP_CONFIG = {
  // 「登録・申請の代行を相談する」ボタンのつなぎ先。
  // 例（Googleフォーム）: "https://docs.google.com/forms/d/e/xxxx/viewform"
  // 例（メール）        : "mailto:contact@example.com"
  // 空欄のままだと「準備中」と表示します。
  contactUrl: "",

  // データの置き場所。後でスプレッドシートやAPIに差し替える場合はここを変えます。
  // （差し替え先も同じ形のJSONを返す必要があります）
  data: {
    facilities: "data/facilities.json",
    availability: "data/availability.json",
    // 予約システムから読み取った実際の空き状況。ここにある施設はサンプルより優先します。
    realAvailability: "data/availability-real.json",
    guides: "data/guides.json",
    private: "data/private.json",
  },
};
