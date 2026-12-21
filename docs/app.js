(function () {
  const D = window.ZSDW;
  const PAGE = 45;
  const byId = Object.fromEntries(D.items.map(i => [i.id, i]));
  const DIR = D.dir || [];
  const dirNames = new Set(DIR.map(x => x.n));
  const NEWS = "~news"; // 新闻搜索带来的零散媒体，合成一组
  D.items.forEach(i => { i.t0 = new Date(i.d + "Z"); });
  D.items.sort((a, b) => b.t0 - a.t0);

  // —— 语言：网址 ?lang=en / ?lang=zh 优先，其次记住的选择，最后看读者设备语言 ——
  const qLang = new URLSearchParams(location.search).get("lang");
  if (qLang === "en" || qLang === "zh") localStorage.setItem("zsdw-lang", qLang);
  let L = localStorage.getItem("zsdw-lang") || ((navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en");

  const pad = n => String(n).padStart(2, "0");
  const T = {
    zh: {
      week: ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"],
      all: "全部", following: "我的关注", picks: "今日精选", picksSub: "Editor's Picks",
      allStories: "全部内容", allSub: "All Stories", n: n => `${n} 篇`,
      srcAll: "全部来源", srcCat: "本栏来源", srcFocus: "来源", news: "新闻搜索",
      only: s => `只看 ${s}`, empty: "这里暂时还没有内容", more: "更多",
      newTag: "新", newSince: n => `自上次来访新增 ${n} 篇`, newHead: "自上次来访新增",
      stale: d => `已超过 ${d} 天没有更新`,
      lang: { zh: "中文原文", ja: "译自日文", en: "译自英文" },
      tag: { zh: "中", ja: "日" },
      theme: { light: "浅色", dark: "深色", auto: "自动" },
      searchRow: "新闻搜索", searchText: xs => `${xs.join("、")} 相关报道，来自 Google 新闻`,
      note: "内容来自以上媒体的公开订阅源和网页，外文由 Claude 翻译摘要（标「中」「日」的为中文、日文原版）。点标题看原文。",
      day: d => `<b>${d.getMonth() + 1}月${d.getDate()}日</b>${T.zh.week[d.getDay()]}`,
      today: n => `${n.getFullYear()}.${pad(n.getMonth() + 1)}.${pad(n.getDate())} · ${T.zh.week[n.getDay()]}`,
    },
    en: {
      week: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      month: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
      all: "All", following: "Following", picks: "Editor's Picks", picksSub: "Today",
      allStories: "All Stories", allSub: "Latest", n: n => `${n} ${n === 1 ? "story" : "stories"}`,
      srcAll: "All sources", srcCat: "Sources", srcFocus: "Sources", news: "News search",
      only: s => `Only ${s}`, empty: "Nothing here yet", more: "More",
      newTag: "New", newSince: n => `${n} new since your last visit`, newHead: "What's New",
      stale: d => `Not updated for over ${d} day${d > 1 ? "s" : ""}`,
      lang: { zh: "Translated from Chinese", ja: "Translated from Japanese", en: "" },
      tag: { zh: "ZH", ja: "JA" },
      theme: { light: "Light", dark: "Dark", auto: "Auto" },
      searchRow: "News search", searchText: xs => `Coverage of ${xs.join(", ")} via Google News`,
      note: "Gathered daily from the public feeds and pages of the outlets above. Chinese and Japanese stories are translated and summarised by Claude (marked ZH / JA). Tap a headline to read the original.",
      day: d => `<b>${T.en.month[d.getMonth()]} ${d.getDate()}</b>${T.en.week[d.getDay()]}`,
      today: n => `${T.en.week[n.getDay()].slice(0, 3)} ${n.getDate()} ${T.en.month[n.getMonth()].slice(0, 3)} ${n.getFullYear()}`,
    },
  };
  const t = () => T[L];

  const $ = s => document.querySelector(s);
  const esc = s => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
  const catName = id => { const c = D.cats.find(c => c.id === id); return c ? (L === "en" ? c.en || c.name : c.name) : ""; };
  const focusName = id => { const f = D.focus.find(f => f.id === id); return f ? (L === "en" ? f.en || f.name : f.name) : id; };

  // 每篇文章在当前语言下显示的标题 / 原文标题 / 摘要
  function txt(i) {
    const lang = i.l || (i.o ? "en" : "zh");
    if (L === "en") {
      const title = i.te || i.t;
      const orig = lang === "en" ? "" : (lang === "zh" ? i.t : i.o);
      return { title, orig: orig && orig !== title ? orig : "", sum: i.ze || i.z, lang };
    }
    return { title: i.t, orig: i.o, sum: i.z, lang };
  }

  // 「新」标记：上次来访之后才收录的文章
  const nowMs = Date.now(), GAP = 30 * 60e3;
  let lastVisit = +localStorage.getItem("zsdw-last") || 0, prevVisit = +localStorage.getItem("zsdw-prev") || 0;
  if (!lastVisit) prevVisit = 0;               // 第一次来：不标
  else if (nowMs - lastVisit > GAP) prevVisit = lastVisit;
  localStorage.setItem("zsdw-prev", String(prevVisit));
  localStorage.setItem("zsdw-last", String(nowMs));
  const isNew = i => !!(prevVisit && i.a && new Date(i.a + "Z").getTime() > prevVisit);
  const newCount = D.items.filter(isNew).length;

  // 动效：系统设置了「减弱动态效果」就全部关掉
  const MOTION = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) && "IntersectionObserver" in window;
  const io = MOTION ? new IntersectionObserver(es => {
    let k = 0;
    es.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      el.style.transitionDelay = Math.min(k++ * 70, 280) + "ms";  // 同一屏的依次出现
      el.classList.add("in");
      io.unobserve(el);
      setTimeout(() => { el.style.transitionDelay = ""; }, 1200);
    });
  }, { rootMargin: "0px 0px -8% 0px" }) : null;
  function reveal(root) {
    root.querySelectorAll(".card:not(.rv), .lead:not(.rv), .pick:not(.rv)").forEach(el => {
      if (!io) return;
      el.classList.add("rv");
      io.observe(el);
    });
    // 已经从缓存里加载好的图，直接显示
    root.querySelectorAll(".fig img").forEach(img => { if (img.complete && img.naturalWidth) img.classList.add("loaded"); });
  }
  // 图片下载好后淡入
  document.addEventListener("load", e => { if (e.target.tagName === "IMG") e.target.classList.add("loaded"); }, true);

  // 刊头：日期 + 时间，跟随读者设备的时区，每 20 秒刷新
  let tz = "";
  try {
    tz = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" }).formatToParts(new Date())
      .find(p => p.type === "timeZoneName").value;
  } catch (e) {}
  function tick() {
    const n = new Date();
    $("#today").innerHTML = `${esc(t().today(n))} · ${hm(n)}${tz ? `<span class="tz"> ${esc(tz)}</span>` : ""}`;
  }
  setInterval(tick, 20000);
  // 更新时间：生成时是北京时间，换算成读者所在时区，格式 yyyy/mm/dd hh:mm
  const bt = new Date(D.built.replace(" ", "T") + ":00+08:00");
  const upd = isNaN(bt) ? esc(D.built)
    : `${bt.getFullYear()}/${pad(bt.getMonth() + 1)}/${pad(bt.getDate())} ${hm(bt)}`;
  function renderStats() {
    let h = `<span>Update: <b>${upd}</b></span>`;
    const hours = isNaN(bt) ? 0 : (Date.now() - bt.getTime()) / 36e5;
    if (hours > 36) h += `<span class="stale">${t().stale(Math.floor(hours / 24))}</span>`;
    if (newCount) h += `<a class="new-link" href="#new">${t().newSince(newCount)}</a>`;
    $("#stats").innerHTML = h;
  }

  // 导航
  const count = f => D.items.filter(f).length;
  let tabs = [], focusTabs = [];
  function renderTabs() {
    tabs = [{ key: "all", label: t().all, n: D.items.length }]
      .concat(D.cats.map(c => ({ key: c.id, label: catName(c.id), n: count(i => i.c === c.id) })).filter(x => x.n > 0));
    focusTabs = D.focus.map(f => ({ key: "f:" + f.id, label: focusName(f.id), n: count(i => i.f.includes(f.id)), focus: true }))
      .filter(x => x.n > 0);
    $("#tabs").innerHTML =
      tabs.map(x => `<button class="tab" data-k="${x.key}">${esc(x.label)}<sup>${x.n}</sup></button>`).join("") +
      (focusTabs.length ? `<span class="tab-sep"></span><span class="tab-label">${t().following}</span>` : "") +
      focusTabs.map(x => `<button class="tab focus-tab" data-k="${x.key}">${esc(x.label)}<sup>${x.n}</sup></button>`).join("") +
      `<span class="tab-ink" aria-hidden="true"></span>`;
    $("#tabs").classList.add("has-ink", "ink-still");
  }
  function moveInk() {
    const bar = $("#tabs"), ink = bar.querySelector(".tab-ink"), on = bar.querySelector(".tab.on");
    if (!ink) return;
    if (!on) { ink.style.opacity = 0; return; }
    ink.style.opacity = 1;
    ink.style.width = on.offsetWidth + "px";
    ink.style.transform = `translateX(${on.offsetLeft}px)`;
    ink.classList.toggle("focus", on.classList.contains("focus-tab"));
    if (bar.classList.contains("ink-still")) requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.remove("ink-still")));
  }

  function meta(i, withDate) {
    const flags = i.f.map(f => `<span class="flag">${esc(focusName(f))}</span>`).join("");
    const lang = t().lang[txt(i).lang] ?? t().lang.en;
    return `<div class="meta">${isNew(i) ? `<span class="new">${t().newTag}</span>` : ""}<button class="src" data-src="${esc(i.s)}" title="${esc(t().only(i.s))}">${esc(i.s)}</button>` +
      (lang ? `<span class="lang">${lang}</span>` : "") + `<span class="dot"></span><span>${esc(catName(i.c))}</span>` +
      `<span class="dot"></span><span>${withDate ? md(i.t0) + " " : ""}${hm(i.t0)}</span>${flags}</div>`;
  }
  function fig(i) {
    if (!i.img) return ph(i);
    return `<a class="fig" href="${esc(i.u)}" target="_blank" rel="noopener"><img src="${esc(i.img)}" alt="" loading="lazy" referrerpolicy="no-referrer"></a>`;
  }
  const ph = i => `<a class="fig ph" href="${esc(i.u)}" target="_blank" rel="noopener"><span>${esc(i.s)}</span></a>`;
  const orig = i => { const o = txt(i).orig; return o ? `<p class="orig">${esc(o)}</p>` : ""; };
  const link = i => `<a href="${esc(i.u)}" target="_blank" rel="noopener">${esc(txt(i).title)}</a>`;
  const sum = i => esc(txt(i).sum);

  function card(i) {
    return `<article class="card" data-id="${i.id}">${fig(i)}${meta(i)}<h3 class="title">${link(i)}</h3>${orig(i)}<p class="sum">${sum(i)}</p></article>`;
  }

  function renderPicks() {
    const picks = D.picks.map(id => byId[id]).filter(Boolean);
    if (!picks.length) { $("#picks").innerHTML = ""; return; }
    // 头条优先用有图的那篇
    const li = Math.max(0, picks.findIndex(i => i.img));
    const lead = picks[li];
    const rest = picks.filter((_, k) => k !== li);
    const pd = D.pickDate ? D.pickDate.replace(/-/g, ".") : "";
    $("#picks").innerHTML =
      `<div class="sec-head"><h2>${t().picks}</h2><span class="en">${t().picksSub} · ${esc(pd)}</span></div>` +
      `<article class="lead" data-id="${lead.id}">${fig(lead)}<div class="lead-body"><span class="num">01</span>${meta(lead, true)}` +
      `<h3 class="title">${link(lead)}</h3>${orig(lead)}<p class="sum">${sum(lead)}</p></div></article>` +
      `<div class="pick-grid">` +
      rest.map((i, k) => `<article class="pick" data-id="${i.id}">${fig(i)}<div class="body"><span class="num">${pad(k + 2)}</span>${meta(i, true)}` +
        `<h3 class="title">${link(i)}</h3></div><p class="sum">${sum(i)}</p></article>`).join("") +
      `</div>`;
    reveal($("#picks"));
  }

  let list = [], shown = 0, key = "all", src = "";
  function renderFeed(reset) {
    const box = $("#feed");
    if (reset) { box.innerHTML = ""; shown = 0; }
    const slice = list.slice(shown, shown + PAGE);
    let html = "", lastDay = shown ? dayKey(list[shown - 1].t0) : null, open = false;
    if (shown && slice.length) {
      // 接着上一页的最后一组
      const lastGrid = box.querySelector(".grid:last-of-type");
      if (lastGrid && dayKey(slice[0].t0) === lastDay) {
        let k = 0;
        while (k < slice.length && dayKey(slice[k].t0) === lastDay) k++;
        lastGrid.insertAdjacentHTML("beforeend", slice.slice(0, k).map(card).join(""));
        slice.splice(0, k);
      }
    }
    for (const i of slice) {
      const dk = dayKey(i.t0);
      if (dk !== lastDay) {
        if (open) html += "</div>";
        html += `<div class="day-head">${t().day(i.t0)}</div><div class="grid">`;
        open = true; lastDay = dk;
      }
      html += card(i);
    }
    if (open) html += "</div>";
    if (!list.length) html = `<div class="empty">${t().empty}</div>`;
    box.insertAdjacentHTML("beforeend", html);
    shown += PAGE;
    $("#more").hidden = shown >= list.length;
    reveal(box);
  }

  const parseHash = () => {
    const h = location.hash.slice(1), k = h.indexOf("/");
    return k < 0 ? [decodeURIComponent(h) || "all", ""] : [decodeURIComponent(h.slice(0, k)) || "all", decodeURIComponent(h.slice(k + 1))];
  };
  const go = (k, s) => { location.hash = k === "all" && !s ? "" : encodeURIComponent(k) + (s ? "/" + encodeURIComponent(s) : ""); };
  const srcLabel = s => (s === NEWS ? t().news : s);

  // 「本栏来源」：这一栏的文章来自哪几家，点一下只看这一家
  function srcLine(base) {
    const n = {};
    base.forEach(i => { const k = dirNames.has(i.s) ? i.s : NEWS; n[k] = (n[k] || 0) + 1; });
    const names = Object.keys(n).filter(k => k !== NEWS).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
    if (n[NEWS]) names.push(NEWS);
    if (!names.length) return "";
    const lab = key === "all" ? t().srcAll : key.startsWith("f:") ? t().srcFocus : t().srcCat;
    const btn = (k, text, c) => `<button class="${src === k ? "on" : ""}" data-src="${esc(k)}">${esc(text)}<sup>${c}</sup></button>`;
    return `<div class="src-line"><span class="src-lab">${lab}</span><div class="src-list">` +
      btn("", t().all, base.length) + names.map(k => btn(k, srcLabel(k), n[k])).join("") + `</div></div>`;
  }

  function select(k, s) {
    key = k === "new" && newCount ? "new" : tabs.concat(focusTabs).some(x => x.key === k) ? k : "all";
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("on", b.dataset.k === key));
    if (key === "all") list = D.items;
    else if (key === "new") list = D.items.filter(isNew);
    else if (key.startsWith("f:")) list = D.items.filter(i => i.f.includes(key.slice(2)));
    else list = D.items.filter(i => i.c === key);
    const base = list;
    src = s && base.some(i => (s === NEWS ? !dirNames.has(i.s) : i.s === s)) ? s : "";
    if (src) list = base.filter(i => (src === NEWS ? !dirNames.has(i.s) : i.s === src));
    const showPicks = key === "all" && !src;
    $("#picks").style.display = showPicks ? "" : "none";
    if (showPicks) renderPicks();
    renderFeed(true);
    const head = key === "all" ? t().allStories : key === "new" ? t().newHead : (tabs.concat(focusTabs).find(x => x.key === key) || {}).label;
    const sub = src || key !== "all" ? t().n(list.length) : t().allSub;
    $("#feed").insertAdjacentHTML("afterbegin",
      `<div class="sec-head"><h2>${esc(head)}${src ? `<span class="h-src"> · ${esc(srcLabel(src))}</span>` : ""}</h2><span class="en">${sub}</span></div>` + srcLine(base));
    // 来源行（手机上可左右滑）：按能否继续滑动加淡出；选中的来源滑进可见区
    const sl = $("#feed .src-list");
    if (sl) {
      const fade = () => {
        sl.classList.toggle("more-l", sl.scrollLeft > 8);
        sl.classList.toggle("more-r", sl.scrollLeft + sl.clientWidth < sl.scrollWidth - 8);
      };
      const on = sl.querySelector("button.on");
      if (on && on.offsetLeft + on.offsetWidth > sl.clientWidth) sl.scrollLeft = on.offsetLeft - sl.offsetLeft - 24;
      sl.addEventListener("scroll", fade, { passive: true });
      fade();
    }
    // 只横向滚动导航本身，把选中的标签带进可见区
    const bar = $("#tabs"), active = bar.querySelector(".tab.on");
    if (active) {
      const l = active.offsetLeft - bar.offsetLeft, r = l + active.offsetWidth;
      if (key === "all") bar.scrollLeft = 0;
      else if (l < bar.scrollLeft || r > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = l - (bar.clientWidth - active.offsetWidth) / 2;
    }
    edges();
    moveInk();
  }

  $("#tabs").addEventListener("click", e => {
    const b = e.target.closest(".tab");
    if (!b) return;
    go(b.dataset.k, "");
    if (b.dataset.k === "all") select("all", "");
    toTop();
  });
  function toTop() {
    const top = document.querySelector(".tabs-bar").offsetTop;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "smooth" });
  }
  // 点「本栏来源」里的网站名，或文章上的网站名：只看这一家
  document.addEventListener("click", e => {
    const b = e.target.closest(".src-line button, .meta .src");
    if (!b) return;
    if (b.closest(".src-line")) { go(key, b.dataset.src || ""); return; }
    // 文章上的网站名：在当前栏里只看这一家（关注栏则回到全部）；再点一次取消
    const s = dirNames.has(b.dataset.src) ? b.dataset.src : NEWS;
    const k = key.startsWith("f:") ? "all" : key;
    const next = s === src && k === key ? "" : s;
    if (k === "all" && !next) { history.replaceState(null, "", location.pathname + location.search); select("all", ""); }
    else go(k, next);
    toTop();
  });
  window.addEventListener("hashchange", () => select(...parseHash()));
  // 图片加载失败：换成同尺寸的占位块（来源名）
  document.addEventListener("error", e => {
    const img = e.target;
    if (img.tagName !== "IMG") return;
    const a = img.closest(".fig");
    if (!a) return;
    const art = img.closest("article"), id = art && art.dataset.id;
    a.classList.add("ph");
    a.innerHTML = `<span>${esc(id && byId[id] ? byId[id].s : "")}</span>`;
  }, true);
  // 导航还能左右滑时，在边缘加淡出提示
  function edges() {
    const bar = $("#tabs");
    bar.classList.toggle("more-l", bar.scrollLeft > 2);
    bar.classList.toggle("more-r", bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2);
  }
  $("#tabs").addEventListener("scroll", edges, { passive: true });
  window.addEventListener("resize", () => {
    edges();
    $("#tabs").classList.add("ink-still"); moveInk();
    const sl = $("#feed .src-list");
    if (sl) sl.dispatchEvent(new Event("scroll"));
  });
  $("#more").addEventListener("click", () => renderFeed(false));

  // 底部信源表：按分类列出，点名字去对方网站
  function renderFoot() {
    if (DIR.length) {
      $("#foot-sources").innerHTML = D.cats.map(c => {
        const xs = DIR.filter(x => x.c === c.id);
        return xs.length ? `<div class="dir-row"><b>${esc(catName(c.id))}</b><span class="dir-list">` +
          xs.map(x => `<span class="dir-item"><a href="${esc(x.h)}" target="_blank" rel="noopener">${esc(x.n)}</a>${t().tag[x.l] ? `<i>${t().tag[x.l]}</i>` : ""}</span>`).join("") +
          `</span></div>` : "";
      }).join("") + (D.search && D.search.length ? `<div class="dir-row"><b>${t().searchRow}</b><span>${esc(t().searchText(D.search.map(s => {
        const f = D.focus.find(f => f.name === s || f.en === s); return f ? focusName(f.id) : s;
      })))}</span></div>` : "");
    } else {
      $("#foot-sources").textContent = [...new Set(D.items.map(i => i.s))].join(" · ");
    }
    $(".foot-note").textContent = t().note;
  }

  // 切换语言：整页重画，停在原来的栏目
  function render() {
    document.documentElement.lang = L === "en" ? "en" : "zh-CN";
    document.body.classList.toggle("lang-en", L === "en");
    // 英文模式：刊头大字换成 The Omnivore，中文名退到小字
    $(".mast-title h1").textContent = L === "en" ? "The Omnivore" : "杂食动物";
    $(".mast-en").textContent = L === "en" ? "杂食动物" : "The Omnivore";
    tick();
    $("#more").textContent = t().more;
    document.querySelectorAll(".seg-theme button").forEach(b => {
      const sp = b.querySelector("span"); if (sp) sp.textContent = t().theme[b.dataset.m]; b.title = t().theme[b.dataset.m];
    });
    renderTabs();
    renderStats();
    renderFoot();
    select(...parseHash());
    window.dispatchEvent(new Event("zsdw-relayout"));
  }
  window.ZSDW_LANG = {
    get: () => L,
    set: l => {
      if (l === L) return;
      L = l; localStorage.setItem("zsdw-lang", l);
      // 网址里的 ?lang= 跟着改，复制出去的链接就是当前语言
      const u = new URL(location.href); u.searchParams.set("lang", l); history.replaceState(null, "", u);
      render();
    },
  };
  render();
  document.fonts && document.fonts.ready.then(() => { $("#tabs").classList.add("ink-still"); moveInk(); });
})();
