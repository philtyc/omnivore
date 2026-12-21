(function () {
  const D = window.ZSDW;
  const PAGE = 45;
  const WEEK = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const catName = Object.fromEntries(D.cats.map(c => [c.id, c.name]));
  const focusName = Object.fromEntries(D.focus.map(f => [f.id, f.name]));
  const byId = Object.fromEntries(D.items.map(i => [i.id, i]));
  const DIR = D.dir || [];
  const dirNames = new Set(DIR.map(x => x.n));
  const NEWS = "~news"; // 新闻搜索带来的零散媒体，合成一组
  const LANG = { zh: "中文原文", ja: "译自日文", en: "译自英文" };
  D.items.forEach(i => { i.t0 = new Date(i.d + "Z"); });
  D.items.sort((a, b) => b.t0 - a.t0);

  const $ = s => document.querySelector(s);
  const esc = s => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const md = d => `${d.getMonth() + 1}/${d.getDate()}`;

  // 刊头
  const now = new Date();
  // 刊头日期 + 时间：跟随读者设备的时区，每 20 秒刷新
  let tz = "";
  try {
    tz = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" }).formatToParts(new Date())
      .find(p => p.type === "timeZoneName").value;
  } catch (e) {}
  function tick() {
    const n = new Date();
    $("#today").textContent = `${n.getFullYear()}.${pad(n.getMonth() + 1)}.${pad(n.getDate())} · ${WEEK[n.getDay()]} · ${hm(n)}${tz ? " " + tz : ""}`;
  }
  tick(); setInterval(tick, 20000);
  // 只显示更新时间：Update: yymmdd hh:mm
  // 更新时间：生成时是北京时间，换算成读者所在时区，格式 yyyy/mm/dd hh:mm
  const bt = new Date(D.built.replace(" ", "T") + ":00+08:00");
  const upd = isNaN(bt) ? esc(D.built)
    : `${bt.getFullYear()}/${pad(bt.getMonth() + 1)}/${pad(bt.getDate())} ${hm(bt)}`;
  $("#stats").innerHTML = `<span>Update: <b>${upd}</b></span>`;

  // 导航
  const count = f => D.items.filter(f).length;
  const tabs = [{ key: "all", label: "全部", n: D.items.length }]
    .concat(D.cats.map(c => ({ key: c.id, label: c.name, n: count(i => i.c === c.id) })));
  const focusTabs = D.focus.map(f => ({ key: "f:" + f.id, label: f.name, n: count(i => i.f.includes(f.id)), focus: true }))
    .filter(t => t.n > 0);
  $("#tabs").innerHTML =
    tabs.map(t => `<button class="tab" data-k="${t.key}">${esc(t.label)}<sup>${t.n}</sup></button>`).join("") +
    (focusTabs.length ? `<span class="tab-sep"></span><span class="tab-label">我的关注</span>` : "") +
    focusTabs.map(t => `<button class="tab focus-tab" data-k="${t.key}">${esc(t.label)}<sup>${t.n}</sup></button>`).join("");

  function meta(i, withDate) {
    const flags = i.f.map(f => `<span class="flag">${esc(focusName[f] || f)}</span>`).join("");
    const lang = LANG[i.l || (i.o ? "en" : "zh")] || "译自外文";
    return `<div class="meta"><button class="src" data-src="${esc(i.s)}" title="只看 ${esc(i.s)}">${esc(i.s)}</button><span class="lang">${lang}</span><span class="dot"></span><span>${esc(catName[i.c] || "")}</span>` +
      `<span class="dot"></span><span>${withDate ? md(i.t0) + " " : ""}${hm(i.t0)}</span>${flags}</div>`;
  }
  function fig(i) {
    if (!i.img) return ph(i);
    return `<a class="fig" href="${esc(i.u)}" target="_blank" rel="noopener"><img src="${esc(i.img)}" alt="" loading="lazy" referrerpolicy="no-referrer"></a>`;
  }
  const ph = i => `<a class="fig ph" href="${esc(i.u)}" target="_blank" rel="noopener"><span>${esc(i.s)}</span></a>`;
  const orig = i => (i.o ? `<p class="orig">${esc(i.o)}</p>` : "");
  const link = i => `<a href="${esc(i.u)}" target="_blank" rel="noopener">${esc(i.t)}</a>`;

  function card(i) {
    return `<article class="card" data-id="${i.id}">${fig(i)}${meta(i)}<h3 class="title">${link(i)}</h3>${orig(i)}<p class="sum">${esc(i.z)}</p></article>`;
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
      `<div class="sec-head"><h2>今日精选</h2><span class="en">Editor's Picks · ${esc(pd)}</span></div>` +
      `<article class="lead" data-id="${lead.id}">${fig(lead)}<div class="lead-body"><span class="num">01</span>${meta(lead, true)}` +
      `<h3 class="title">${link(lead)}</h3>${orig(lead)}<p class="sum">${esc(lead.z)}</p></div></article>` +
      `<div class="pick-grid">` +
      rest.map((i, k) => `<article class="pick" data-id="${i.id}">${fig(i)}<div class="body"><span class="num">${pad(k + 2)}</span>${meta(i, true)}` +
        `<h3 class="title">${link(i)}</h3></div><p class="sum">${esc(i.z)}</p></article>`).join("") +
      `</div>`;
  }

  let list = [], shown = 0, key = "all", src = "";
  const parseHash = () => {
    const h = location.hash.slice(1), k = h.indexOf("/");
    return k < 0 ? [decodeURIComponent(h) || "all", ""] : [decodeURIComponent(h.slice(0, k)) || "all", decodeURIComponent(h.slice(k + 1))];
  };
  const go = (k, s) => { location.hash = k === "all" && !s ? "" : encodeURIComponent(k) + (s ? "/" + encodeURIComponent(s) : ""); };
  const srcLabel = s => (s === NEWS ? "新闻搜索" : s);

  // 「本栏来源」：这一栏的文章来自哪几家，点一下只看这一家
  function srcLine(base) {
    const n = {};
    base.forEach(i => { const k = dirNames.has(i.s) ? i.s : NEWS; n[k] = (n[k] || 0) + 1; });
    const names = Object.keys(n).filter(k => k !== NEWS).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
    if (n[NEWS]) names.push(NEWS);
    if (!names.length) return "";
    const lab = key === "all" ? "全部来源" : key.startsWith("f:") ? "来源" : "本栏来源";
    const btn = (k, text, c) => `<button class="${src === k ? "on" : ""}" data-src="${esc(k)}">${esc(text)}<sup>${c}</sup></button>`;
    return `<div class="src-line"><span class="src-lab">${lab}</span><div class="src-list">` +
      btn("", "全部", base.length) + names.map(k => btn(k, srcLabel(k), n[k])).join("") + `</div></div>`;
  }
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
        html += `<div class="day-head"><b>${i.t0.getMonth() + 1}月${i.t0.getDate()}日</b>${WEEK[i.t0.getDay()]}</div><div class="grid">`;
        open = true; lastDay = dk;
      }
      html += card(i);
    }
    if (open) html += "</div>";
    if (!list.length) html = `<div class="empty">这里暂时还没有内容</div>`;
    box.insertAdjacentHTML("beforeend", html);
    shown += PAGE;
    $("#more").hidden = shown >= list.length;
  }

  function select(k, s) {
    key = tabs.concat(focusTabs).some(t => t.key === k) ? k : "all";
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("on", b.dataset.k === key));
    if (key === "all") list = D.items;
    else if (key.startsWith("f:")) list = D.items.filter(i => i.f.includes(key.slice(2)));
    else list = D.items.filter(i => i.c === key);
    const base = list;
    src = s && base.some(i => (s === NEWS ? !dirNames.has(i.s) : i.s === s)) ? s : "";
    if (src) list = base.filter(i => (src === NEWS ? !dirNames.has(i.s) : i.s === src));
    const showPicks = key === "all" && !src;
    $("#picks").style.display = showPicks ? "" : "none";
    if (showPicks) renderPicks();
    renderFeed(true);
    const head = key === "all" ? "全部内容" : (tabs.concat(focusTabs).find(t => t.key === key) || {}).label;
    const sub = src || key !== "all" ? `${list.length} 篇` : "All Stories";
    $("#feed").insertAdjacentHTML("afterbegin",
      `<div class="sec-head"><h2>${esc(head)}${src ? `<span class="h-src"> · ${esc(srcLabel(src))}</span>` : ""}</h2><span class="en">${sub}</span></div>` + srcLine(base));
    // 只横向滚动导航本身，把选中的标签带进可见区
    const bar = $("#tabs"), active = bar.querySelector(".tab.on");
    if (active) {
      const l = active.offsetLeft - bar.offsetLeft, r = l + active.offsetWidth;
      if (key === "all") bar.scrollLeft = 0;
      else if (l < bar.scrollLeft || r > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = l - (bar.clientWidth - active.offsetWidth) / 2;
    }
    edges();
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
    if (k === "all" && !next) { history.replaceState(null, "", location.pathname); select("all", ""); }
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
  window.addEventListener("resize", edges);
  $("#more").addEventListener("click", () => renderFeed(false));

  // 底部信源表：按分类列出，点名字去对方网站
  if (DIR.length) {
    $("#foot-sources").innerHTML = D.cats.map(c => {
      const xs = DIR.filter(x => x.c === c.id);
      return xs.length ? `<div class="dir-row"><b>${esc(c.name)}</b><span>` +
        xs.map(x => `<a href="${esc(x.h)}" target="_blank" rel="noopener">${esc(x.n)}</a>${x.l !== "en" ? `<i>${x.l === "zh" ? "中" : "日"}</i>` : ""}`).join("<em>·</em>") +
        `</span></div>` : "";
    }).join("") + (D.search && D.search.length ? `<div class="dir-row"><b>新闻搜索</b><span>${D.search.map(esc).join("、")} 相关报道，来自 Google 新闻</span></div>` : "");
  } else {
    $("#foot-sources").textContent = "信源：" + [...new Set(D.items.map(i => i.s))].join(" · ");
  }
  select(...parseHash());
})();
