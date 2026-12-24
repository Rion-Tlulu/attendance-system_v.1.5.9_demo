/*
 * デモプレイ：画面を自動で操作し、右下の説明ガイドで内容を紹介する。
 *
 * - config.settings_demo で起動した場合だけ読み込まれる（demo/middleware.py）。
 * - 画面の移動（ログイン・打刻など）をまたいで続けるため、進み具合を sessionStorage に記録する。
 * - 紹介の内容は buildScenario() にまとめている。文章や順番はここを直す。
 */
(() => {
  "use strict";

  const configElement = document.getElementById("demo-config");
  if (!configElement || window.demoPlayLoaded) return;
  window.demoPlayLoaded = true;
  const config = JSON.parse(configElement.textContent);

  const STORE_KEY = "demoPlay";
  // read: 説明1文字あたりの時間、type: 入力1文字、move: カーソル移動、after: 操作後の間（ミリ秒）
  const SPEEDS = {
    slow: { label: "ゆっくり", base: 2200, read: 110, type: 170, move: 1000, after: 1100 },
    normal: { label: "普通", base: 1200, read: 65, type: 90, move: 650, after: 650 },
    fast: { label: "はやい", base: 500, read: 22, type: 30, move: 300, after: 250 },
  };
  const PARTS = [
    "第1部 社員画面（一般社員）",
    "第2部 業務管理者（経理・総務部など）",
    "第3部 社員 ⇔ 業務管理者の往復",
  ];

  /* ==================================================
     紹介の内容（全10項目）
  ================================================== */

  function buildScenario() {
    const { employee, admin, finalize, incomplete, newHire, missingDay, password } = config;
    const items = [];
    const item = (part, name, steps) => items.push({ part, name, steps });

    const say = (title, text, target, extra) => ({ guide: { title, text }, target, ...extra });
    const type = (target, value) => ({ action: "type", target, value });
    const setValue = (target, value, extra) => ({ action: "set", target, value, ...extra });
    const click = (target, expect, extra) => ({ action: "click", target, expect, ...extra });
    const side = (label, path) => click(".side-navigation a.side-link", { path }, { text: label });

    const home = "^/employee/$";
    const loginPage = "^/accounts/login/$";

    const login = (person, title, text) => [
      say(title, text, "#id_username"),
      type("#id_username", person.number),
      type("#id_password", password),
      click(".auth-submit", { path: home }),
    ];
    const logout = (title, text) => [
      say(title, text, ".topbar-logout__button"),
      click(".topbar-logout__button", { path: loginPage }),
    ];
    const clock = (kind, title, text) => [
      say(title, text, `.clock-button--${kind}`),
      click(`.clock-button--${kind}`, { path: loginPage, selector: "[data-clock-result]" }),
    ];
    const autoLogout = (label) => say(
      "自動ログアウト",
      `${label}を記録すると、自動でログアウトします。記録した種別と時刻だけが表示され、次の人がすぐに使えます。`,
      "[data-clock-result]",
    );

    /* ---------- 第1部：一般社員 ---------- */

    item(0, "ログイン", [
      say("ログインをする", `社員番号とパスワードを入力します。一般社員の${employee.name}さんでログインします。`, ".auth-card__main"),
      type("#id_username", employee.number),
      type("#id_password", password),
      say("ログインをする", "「ログイン」を押します。", ".auth-submit"),
      click(".auth-submit", { path: home }),
    ]);

    item(0, "出勤の打刻と自動ログアウト", [
      say("打刻ホーム", "現在の時刻と勤務状態が表示されます。今の状態で押せるボタンだけが並びます。", ".e01-clock-panel"),
      say("打刻の注意書き", "打刻すると自動でログアウトすることを、押す前に案内しています。", "#clock-auto-logout-note"),
      ...clock("clock_in", "出勤を打刻する", "「出勤」を押します。"),
      autoLogout("出勤"),
    ]);

    item(0, "休憩開始・休憩終了の打刻と自動ログアウト", [
      ...login(employee, "休憩に入る前にログイン", "打刻のたびにログアウトするので、もう一度ログインします。"),
      ...clock("break_start", "休憩開始を打刻する", "勤務中は「休憩開始」と「退勤」を選べます。「休憩開始」を押します。"),
      autoLogout("休憩開始"),
      ...login(employee, "休憩から戻ってログイン", "もう一度ログインします。"),
      ...clock("break_end", "休憩終了を打刻する", "休憩中は「休憩終了」だけが表示され、押し間違いを防ぎます。"),
      autoLogout("休憩終了"),
    ]);

    item(0, "退勤の打刻と自動ログアウト", [
      ...login(employee, "退勤するためにログイン", "仕事が終わったら、ログインします。"),
      say("今日の記録", "出勤と休憩の記録が、時刻の順に残っています。", ".e01-history-panel"),
      ...clock("clock_out", "退勤を打刻する", "「退勤」を押します。"),
      autoLogout("退勤"),
    ]);

    item(0, "自分の勤怠を確認", [
      ...login(employee, "勤怠を確認する", "自分の記録は、いつでも確認できます。"),
      say("自分の勤怠を開く", "左のメニューから「自分の勤怠」を開きます。", ".side-navigation a.side-link", { text: "自分の勤怠" }),
      side("自分の勤怠", "^/employee/monthly/$"),
      say("月の集計", "勤務日数・実働時間・休憩時間が自動で集計されます。", ".mini-stats"),
      click("a[data-open-details]", null),
      click("#f11-e02 [data-f11-show]", null),
      say("実働時間のグラフ", "日ごとの実働時間をグラフでも確認できます。", "#f11-e02 .f11-chart__canvas-wrap"),
      ...logout("ログアウトする", "第1部の一般社員の紹介はここまでです。次は業務管理者です。"),
    ]);

    /* ---------- 第2部：業務管理者 ---------- */

    const monthSearch = (month) => [
      setValue("#a01-month", month),
      click(".filter-bar__actions button[type=submit]", { search: `month=${month}` }),
    ];
    const incompleteIsLastMonth = missingDay.month !== config.currentMonth;

    item(1, "勤怠一覧と未完了の確認", [
      ...login(admin, "業務管理者でログイン", `経理部の${admin.name}さんは、業務管理者の権限を持っています。`),
      say("管理者画面へ切り替える", "右上の「管理者画面へ」を押します。権限のある人にだけ表示されます。", ".topbar-switch"),
      click(".topbar-switch", { path: "^/management/attendance/$" }),
      ...(incompleteIsLastMonth ? monthSearch(missingDay.month) : []),
      say("勤怠一覧", "全社員の勤務日数、未完了、申請待ち、月次確定の状況を一覧で確認できます。", ".card--flush"),
      say("確認が必要な件数", `打刻忘れがあると「未完了勤務」に数えます。今回は${incomplete.name}さんの退勤がありません。`, ".stat-cards"),
      click('.stat-card a[href*="status=incomplete"]', { search: "status=incomplete" }),
      say("対象者を絞り込む", "ワンクリックで、対象の社員だけに絞り込めます。", ".card--flush"),
    ]);

    const finalizeButton = 'form[action$="/finalize/"] button[type=submit]';

    item(1, "月次確定と CSV 出力", [
      say("経理の月次処理", "次は経理の作業です。「勤怠一覧」を開き直します。", ".side-navigation a.side-link", { text: "勤怠一覧" }),
      side("勤怠一覧", "^/management/attendance/$"),
      say("前月を締める", "給与計算の前に、前月の勤怠を確定します。対象月を前月にして検索します。", "#a01-month"),
      ...monthSearch(config.previousMonth),
      say("社員の月次詳細を開く", `${finalize.name}さんの「詳細」を開きます。`, `a[aria-label*="（${finalize.number}）の月次詳細"]`),
      click(`a[aria-label*="（${finalize.number}）の月次詳細"]`, { path: "^/management/employees/\\d+/months/" }),
      say("確定前の確認", "未完了の勤務、審査中の申請、データの整合性を自動で検査します。", ".check-strip"),
      say("照合を確認する", "休暇などの管理資料と照らし合わせたら、チェックを入れます。", "input[name=checked_no_record]"),
      click("input[name=checked_no_record]", null),
      say("月次確定する", "確定すると、この月の打刻や修正はできなくなります。", finalizeButton),
      click(finalizeButton, { selector: ".flash", text: "確定しました" }),
      say("CSV を出力する", "確定したデータから、出力IDを作成します。", ".csv-card button[type=submit]"),
      click(".csv-card button[type=submit]", { path: "^/management/exports/" }),
      say("日次明細と月次集計", "同じ出力IDで2種類の CSV を取得し、給与担当者へ渡せます。確定を解除すると、古いCSVは取得できなくなります。", ".card--pad-lg"),
    ]);

    item(1, "社員登録（社員番号の自動採番）", [
      say("社員を登録する", "総務の作業として、新しく入社した社員を登録します。「社員管理」を開きます。", ".side-navigation a.side-link", { text: "社員管理" }),
      side("社員管理", "^/management/employees/$"),
      click('a[href$="/management/employees/new/"]', { path: "^/management/employees/new/$" }),
      say("氏名と部署を入力する", "氏名を入力して、部署を選びます。", "#id_last_name"),
      type("#id_last_name", newHire.lastName),
      type("#id_first_name", newHire.firstName),
      { action: "select", target: "#id_department_choice", value: newHire.department },
      say("社員番号の自動採番", "部署を選ぶと、部署ごとの次の社員番号が自動で表示されます。", "#employee-number-candidate:not(.is-message)"),
      setValue("#id_hire_date", newHire.hireDate),
      click("button[name=preview]", { selector: "#employee-confirm-form" }),
      say("内容を確認して登録", "確認画面で内容を確かめてから登録します。", "#employee-confirm-form button[type=submit]"),
      click("#employee-confirm-form button[type=submit]", { selector: "#issued-password" }),
      say("初期パスワードの発行", "初期パスワードは自動で作られ、この画面で一度だけ表示します。本人は初回ログインで変更します。", "#issued-password"),
      say("社員管理へ戻る", "登録した社員が一覧に追加されます。", 'a.btn[href$="/management/employees/"]'),
      click('a.btn[href$="/management/employees/"]', { path: "^/management/employees/$" }),
      say("登録を確認", "新しい社員が一覧に追加されました。", ".data-table tbody tr, .mobile-cards article", { text: newHire.lastName }),
      ...logout("ログアウトする", "第2部の業務管理者の紹介はここまでです。次は、社員と業務管理者の往復です。"),
    ]);

    /* ---------- 第3部：往復 ---------- */

    const openMissingDay = (title, text) => [
      side("自分の勤怠", "^/employee/monthly/$"),
      ...(missingDay.month !== config.currentMonth
        ? [click(`.month-nav a[href*="month=${missingDay.month}"]`, { search: `month=${missingDay.month}` })]
        : []),
      say(title, text, `a[href="${missingDay.path}"]`),
      click(`a[href="${missingDay.path}"]`, { path: `^${missingDay.path}$` }),
    ];

    item(2, "打刻忘れの修正申請 → 承認", [
      ...login(employee, "社員：打刻忘れに気づく", `${employee.name}さんは、${missingDay.label}の打刻を忘れていました。ログインします。`),
      ...openMissingDay("社員：忘れた日を開く", `${missingDay.label}は「記録なし」です。「詳細」を開きます。`),
      say("社員：修正を申請する", "打刻の記録は直接書き換えられません。理由を付けて申請します。", 'section[aria-labelledby="correction-title"]'),
      click('a[aria-label="この日の修正を申請する"]', { path: "^/employee/corrections/new/" }),
      say("社員：時刻を入力する", "出勤・退勤と休憩を「追加」して、実際の時刻を入力します。", ".op-table"),
      click('input[name="clock_in_op"][value="add"]', null),
      setValue("#id_clock_in_at", `${missingDay.date}T09:00:00`),
      click('input[name="clock_out_op"][value="add"]', null),
      setValue("#id_clock_out_at", `${missingDay.date}T18:00:00`),
      click("[data-e03-add-break]", null),
      setValue("#id_breaks-0-started_at", `${missingDay.date}T12:00:00`),
      setValue("#id_breaks-0-ended_at", `${missingDay.date}T13:00:00`),
      say("社員：理由を入力する", "なぜ修正が必要なのかを入力します。", "#id_reason"),
      type("#id_reason", "外出先から直帰したため、打刻を忘れました。"),
      click(".card form > button[type=submit]", { selector: "#correction-confirm-form" }, { text: "内容を確認" }),
      say("社員：申請内容の確認", "「修正前」と「申請内容」を見比べてから申請します。", ".card"),
      click("#correction-confirm-form button[type=submit]", { selector: ".flash", text: "受け付けました" }),
      ...logout("社員：申請してログアウト", "申請は業務管理者に通知されます。"),

      ...login(admin, "業務管理者：ログイン", `${admin.name}さんがログインします。通知の件数が増えています。`),
      click(".topbar-switch", { path: "^/management/attendance/$" }),
      say("業務管理者：申請一覧を開く", "左のメニューから「申請一覧」を開きます。", ".side-navigation a.side-link", { text: "申請一覧" }),
      side("申請一覧", "^/management/corrections/$"),
      click("a.request-item", { search: "selected=" }, { text: employee.name }),
      say("業務管理者：内容を審査する", "変更前と申請内容、理由を確認します。自分の申請は、自分では承認できません。", ".split-view__detail .review-card"),
      say("業務管理者：承認する", "問題がなければ承認します。差し戻すときは理由を入力します。", 'button[name="action"][value="approve"]'),
      click('button[name="action"][value="approve"]', { selector: ".flash", text: "処理しました" }),
      ...logout("業務管理者：承認してログアウト", "承認した結果は、申請した社員に通知されます。"),
    ]);

    item(2, "承認結果の通知を確認", [
      ...login(employee, "社員：結果を確認する", "もう一度、社員でログインします。"),
      say("社員：通知を開く", "右上の「通知」に、未読の件数が表示されています。", "#notification-panel-open"),
      click("#notification-panel-open", { selector: "#notification-panel .notice-card" }),
      say("社員：承認の通知", "承認された通知から、対象の申請をすぐに開けます。", "#notification-panel .notice-card", { text: "承認されました" }),
      click("#notification-panel .notice-card__actions button", { path: "^/employee/corrections/\\d+/" }, { within: { selector: "#notification-panel .notice-card", text: "承認されました" } }),
      say("社員：申請の結果", "申請の状態が「承認済み」になり、だれがいつ処理したかも残ります。", ".review-card, .card"),
      ...openMissingDay("社員：勤怠に反映されたか確認", `${missingDay.label}の「詳細」を開きます。`),
      say("原記録と現在の値", "打刻の原記録は変えずに残し、承認した内容が現在の有効な値になります。", ".compare-cards"),
      ...logout("デモを終了する", "ログアウトして、デモプレイを終わります。"),
    ]);

    return items;
  }

  const items = buildScenario();
  const steps = items.flatMap((entry, itemIndex) => entry.steps.map((step) => ({ ...step, itemIndex })));

  /* ==================================================
     進み具合の保存（画面を移動しても続ける）
  ================================================== */

  function loadState() {
    const initial = { active: false, index: 0, phase: "ready", speed: "normal", paused: false, guide: null, folded: null };
    try {
      return { ...initial, ...JSON.parse(window.sessionStorage.getItem(STORE_KEY) || "{}") };
    } catch (_error) {
      return initial;
    }
  }

  const state = loadState();
  const save = () => window.sessionStorage.setItem(STORE_KEY, JSON.stringify(state));
  const speed = () => SPEEDS[state.speed] || SPEEDS.normal;

  /* ==================================================
     画面の部品（説明ガイド・カーソル・強調枠）
  ================================================== */

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, label, onClick) {
    const node = element("button", className, label);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  }

  const ui = {};

  function buildUi() {
    ui.shield = element("div", "demo-shield");
    ui.ring = element("div", "demo-ring");
    ui.cursor = element("div", "demo-cursor");
    ui.panel = element("aside", "demo-panel");
    ui.panel.setAttribute("aria-label", "デモプレイの説明ガイド");

    const head = element("div", "demo-panel__head");
    ui.part = element("span", "demo-panel__part");
    ui.count = element("span", "demo-panel__count");
    ui.fold = button("demo-panel__fold", "小さくする", () => { state.folded = true; save(); render(); });
    head.append(ui.part, ui.count, ui.fold);

    ui.progress = element("div", "demo-panel__progress");
    ui.bar = element("span");
    ui.progress.append(ui.bar);

    const body = element("div", "demo-panel__body");
    body.setAttribute("aria-live", "polite");
    ui.title = element("p", "demo-panel__title");
    ui.text = element("p", "demo-panel__text");
    body.append(ui.title, ui.text);

    const speedGroup = element("div", "demo-panel__speed");
    speedGroup.setAttribute("role", "group");
    speedGroup.setAttribute("aria-label", "説明の速さ");
    speedGroup.append(element("span", "demo-panel__label", "速さ"));
    ui.speedButtons = Object.entries(SPEEDS).map(([key, value]) => {
      const node = button("demo-btn", value.label, () => { state.speed = key; save(); render(); });
      node.dataset.speed = key;
      speedGroup.append(node);
      return node;
    });

    ui.partSelect = element("select", "demo-panel__select");
    ui.partSelect.setAttribute("aria-label", "開始する場所");
    PARTS.forEach((label, index) => {
      const option = element("option", "", index === 0 ? `最初から（${label}）` : `${label}から`);
      option.value = String(index);
      ui.partSelect.append(option);
    });

    ui.actions = element("div", "demo-panel__actions");
    ui.start = button("demo-btn demo-btn--primary", "▶ デモプレイ開始", () => startDemo(Number(ui.partSelect.value)));
    ui.pause = button("demo-btn demo-btn--primary", "一時停止", () => { state.paused = !state.paused; save(); render(); });
    ui.stop = button("demo-btn", "終了", stopDemo);
    ui.actions.append(ui.start, ui.pause, ui.stop);

    ui.panel.append(head, ui.progress, body, speedGroup, ui.partSelect, ui.actions);
    ui.open = button("demo-open", "▶ デモプレイ", () => { state.folded = false; save(); render(); });

    document.body.append(ui.shield, ui.ring, ui.cursor, ui.panel, ui.open);
    if (state.cursor) moveCursor(state.cursor.x, state.cursor.y, 0);
  }

  function render() {
    const step = steps[Math.min(state.index, steps.length - 1)];
    const itemIndex = step.itemIndex;
    const running = state.active;
    // 停止中は、ログイン画面以外では小さく表示して、手動の操作のじゃまをしない。
    const folded = state.folded ?? (!running && window.location.pathname !== "/accounts/login/");

    ui.panel.hidden = folded;
    ui.open.hidden = !folded;
    ui.fold.hidden = running;
    ui.shield.hidden = !running || state.paused;
    ui.cursor.hidden = !running;
    if (!running) ui.ring.hidden = true;
    document.body.classList.toggle("demo-running", running);

    ui.partSelect.hidden = running;
    ui.start.hidden = running;
    ui.pause.hidden = !running;
    ui.stop.hidden = !running;
    ui.progress.hidden = !running;
    ui.pause.textContent = state.paused ? "▶ 再開" : "一時停止";
    ui.speedButtons.forEach((node) => node.setAttribute("aria-pressed", String(node.dataset.speed === state.speed)));

    if (running) {
      ui.part.textContent = PARTS[items[itemIndex].part];
      ui.count.textContent = `${itemIndex + 1} / ${items.length}　${items[itemIndex].name}`;
      ui.bar.style.width = `${Math.round((state.index / steps.length) * 100)}%`;
      // 項目が切り替わった直後に、前の項目の説明を残さない。
      const guide = state.guide?.item === itemIndex ? state.guide : null;
      ui.title.textContent = `＞ ${guide?.title || items[itemIndex].name}`;
      ui.text.textContent = guide?.text || "";
    } else {
      ui.part.textContent = "勤怠管理システム";
      ui.count.textContent = "";
      ui.title.textContent = state.finished ? "＞ デモプレイは以上です" : "＞ デモプレイ（自動操作）";
      ui.text.textContent = state.finished
        ? "ご覧いただきありがとうございました。もう一度見る場合は、開始を押してください。"
        : `主な機能を${items.length}項目で紹介します。開始すると、デモ用のデータを初期状態に戻してから自動で操作します。`;
    }
  }

  function moveCursor(x, y, duration) {
    ui.cursor.style.transitionDuration = `${duration}ms`;
    ui.cursor.style.transform = `translate(${x}px, ${y}px)`;
    state.cursor = { x, y };
  }

  /* ==================================================
     待ち時間と要素の検索
  ================================================== */

  class Cancelled extends Error {}

  let runId = 0;

  const tick = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

  function assertRunning(id) {
    if (id !== runId || !state.active) throw new Cancelled();
  }

  // 一時停止中は時間を進めない。
  async function sleep(ms, id) {
    let remaining = ms;
    do {
      await tick(Math.min(50, Math.max(remaining, 0)));
      assertRunning(id);
      if (!state.paused) remaining -= 50;
    } while (remaining > 0 || state.paused);
  }

  const isVisible = (node) => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== "hidden";

  function find(step) {
    let root = document;
    if (step.within) {
      root = [...document.querySelectorAll(step.within.selector)]
        .find((node) => node.textContent.includes(step.within.text));
      if (!root) return null;
    }
    const nodes = [...root.querySelectorAll(step.target)].filter(isVisible);
    if (step.text) return nodes.find((node) => node.textContent.includes(step.text)) || null;
    return nodes[0] || null;
  }

  async function waitFor(check, id, label) {
    let remaining = 15000;
    for (;;) {
      assertRunning(id);
      const result = check();
      if (result) return result;
      await tick(100);
      if (!state.paused) remaining -= 100;
      if (remaining <= 0) throw new Error(label);
    }
  }

  function expectationMet(expect) {
    if (expect.path && !new RegExp(expect.path).test(window.location.pathname)) return false;
    if (expect.search && !window.location.search.includes(expect.search)) return false;
    if (!expect.selector) return true;
    return [...document.querySelectorAll(expect.selector)]
      .some((node) => !expect.text || node.textContent.includes(expect.text));
  }

  /* ==================================================
     操作の実行
  ================================================== */

  // app.css と同じ幅を境に、左メニューが隠れる狭い画面とみなす。
  const narrow = window.matchMedia("(max-width: 860px)");

  // 狭い画面では左メニューが隠れているため、メニュー内を指す場面だけ開く。
  async function syncMenu(step, id) {
    const side = document.getElementById("app-side");
    const toggle = document.querySelector(".app-menu-toggle");
    if (!side || !toggle || !narrow.matches) return;
    const needed = step.target.startsWith(".side-navigation");
    if (needed === side.classList.contains("is-open")) return;
    if (needed) toggle.click();
    else side.querySelector("[data-side-close]").click();
    await sleep(400, id);
  }

  // 対象を画面の中央付近に出し、説明ガイドと重なる場合はガイドをよける（狭い画面は上、広い画面は左）。
  async function reveal(node, id) {
    const smooth = state.speed !== "fast";
    const tall = node.getBoundingClientRect().height > window.innerHeight * 0.6;
    // 画面上部に固定されたヘッダーに隠れないようにする。
    node.style.scrollMarginTop = "72px";
    node.scrollIntoView({ block: tall ? "start" : "center", inline: "nearest", behavior: smooth ? "smooth" : "auto" });
    await sleep(smooth ? 450 : 100, id);

    ui.panel.classList.remove("demo-panel--left", "demo-panel--top");
    const target = node.getBoundingClientRect();
    const panel = ui.panel.getBoundingClientRect();
    const overlaps = target.right > panel.left && target.left < panel.right
      && target.bottom > panel.top && target.top < panel.bottom;
    if (!overlaps) return;
    if (narrow.matches) {
      // 上へ移すと対象の先頭が隠れる場合は、下のままにする。
      if (target.top > window.innerHeight * 0.4) ui.panel.classList.add("demo-panel--top");
    } else if (target.left + target.width / 2 > window.innerWidth / 2) {
      ui.panel.classList.add("demo-panel--left");
    }
  }

  let highlighted = null;

  function positionRing() {
    if (!highlighted || !highlighted.isConnected || !isVisible(highlighted)) {
      ui.ring.hidden = true;
    } else {
      const rect = highlighted.getBoundingClientRect();
      ui.ring.hidden = false;
      ui.ring.style.left = `${rect.left - 6}px`;
      ui.ring.style.top = `${rect.top - 6}px`;
      ui.ring.style.width = `${rect.width + 12}px`;
      ui.ring.style.height = `${rect.height + 12}px`;
    }
    window.requestAnimationFrame(positionRing);
  }

  async function pointAt(node, id) {
    const rect = node.getBoundingClientRect();
    const x = rect.left + Math.min(rect.width / 2, 120);
    const y = rect.top + Math.min(rect.height / 2, 60);
    moveCursor(x, y, speed().move);
    await sleep(speed().move, id);
  }

  function emit(node, type) {
    node.dispatchEvent(new Event(type, { bubbles: true }));
  }

  // タッチ操作の端末では、画面キーボードが開かないようにフォーカスしない。
  function focusField(node) {
    if (!window.matchMedia("(pointer: coarse)").matches) node.focus({ preventScroll: true });
  }

  async function perform(step, node, id) {
    if (step.action === "type") {
      focusField(node);
      node.value = "";
      for (const char of step.value) {
        node.value += char;
        emit(node, "input");
        await sleep(speed().type, id);
      }
      emit(node, "change");
    } else if (step.action === "set") {
      focusField(node);
      node.value = step.value;
      emit(node, "input");
      emit(node, "change");
    } else if (step.action === "select") {
      const option = [...node.options].find((entry) => entry.textContent.includes(step.value));
      if (!option) throw new Error(step.value);
      node.value = option.value;
      emit(node, "input");
      emit(node, "change");
    } else if (step.action === "click") {
      ui.cursor.classList.add("demo-cursor--click");
      await sleep(250, id);
      ui.cursor.classList.remove("demo-cursor--click");
    }
  }

  function advance() {
    state.index += 1;
    state.phase = "ready";
    save();
  }

  async function runStep(step, id) {
    if (state.phase !== "clicked") {
      if (step.guide) {
        state.guide = { ...step.guide, item: step.itemIndex };
        save();
      }
      render();
      await syncMenu(step, id);
      const node = await waitFor(() => find(step), id, step.target);
      await reveal(node, id);
      highlighted = node;
      await pointAt(node, id);
      if (step.guide) {
        await sleep(speed().base + speed().read * step.guide.text.length, id);
      }
      await perform(step, node, id);

      if (step.action === "click") {
        // クリックで画面が切り替わるため、先に進み具合を保存する。
        if (step.expect) {
          state.phase = "clicked";
          save();
        } else {
          advance();
        }
        highlighted = null;
        node.click();
        if (!step.expect) {
          await sleep(speed().after, id);
          return;
        }
      } else {
        advance();
        await sleep(step.action ? speed().after / 2 : 100, id);
        return;
      }
    }

    await waitFor(() => expectationMet(step.expect), id, step.target);
    advance();
    await sleep(speed().after, id);
  }

  async function run() {
    const id = ++runId;
    try {
      while (state.index < steps.length) {
        render();
        await runStep(steps[state.index], id);
      }
      state.active = false;
      state.finished = true;
      state.folded = false;
      highlighted = null;
      save();
      render();
    } catch (error) {
      if (error instanceof Cancelled) return;
      console.error(error);
      highlighted = null;
      stopDemo();
      state.folded = false;
      render();
      ui.title.textContent = "＞ デモを続けられませんでした";
      ui.text.textContent = "画面の操作対象が見つかりませんでした。開始を押すと、最初の状態からやり直します。";
    }
  }

  async function startDemo(part) {
    ui.start.disabled = true;
    ui.text.textContent = "デモ用のデータを準備しています…";
    try {
      const response = await fetch("/demo/reset/", {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-Demo-Play": "1" },
      });
      if (!response.ok) throw new Error(String(response.status));
    } catch (error) {
      console.error(error);
      ui.start.disabled = false;
      ui.text.textContent = "デモ用のデータを準備できませんでした。サーバーの表示を確認してください。";
      return;
    }
    const first = steps.findIndex((step) => items[step.itemIndex].part === part);
    Object.assign(state, {
      active: true, finished: false, paused: false, folded: false,
      index: first, phase: "ready", guide: null, cursor: null,
    });
    save();
    window.location.assign("/accounts/login/");
  }

  function stopDemo() {
    runId += 1;
    Object.assign(state, { active: false, finished: false, paused: false, index: 0, phase: "ready", guide: null, folded: null });
    highlighted = null;
    save();
    render();
    ui.start.disabled = false;
  }

  function init() {
    buildUi();
    render();
    positionRing();
    if (state.active) run();
  }

  // 画面側の初期化（app.js など）が終わってから始める。
  document.addEventListener("DOMContentLoaded", () => window.setTimeout(init, 0), { once: true });
})();
