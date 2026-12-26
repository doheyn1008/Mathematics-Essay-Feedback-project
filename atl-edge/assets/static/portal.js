(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const icons = {
    lock: "M5 11h14v10H5z M8 11V7a4 4 0 1 1 8 0v4",
    refresh: "M20 10A8 8 0 1 0 19 16 M20 4v6h-6",
    sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0",
    moon: "M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z",
    arrow: "m9 6 6 6-6 6", swaps:"M3 7h17l-4-4 M21 17H4l4 4",
    org:"M3 20v-2a6 6 0 0 1 12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 7m1 3q4 1 3 6",
    book:"M3 20V4h18v16z M3 9h18M8 9v11",
    vote:"M4 3h16v14H9l-5 4zM8 10l3 3 5-6",
    flask:"M9 3h6m-5 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8",
  };
  const icon = key => '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + icons[key] + '"/></svg>';
  function navigate(pages, section, navPath, defaultSubtitle) {
    for (const [key, [label]] of Object.entries(pages)) {
      const link = document.createElement("a");
      link.textContent = label;
      link.href = navPath(key);
      if (link.pathname === location.pathname) link.setAttribute("aria-current", "page");
      $("nav").append(link);
    }
    $("nav").querySelector("[aria-current]")?.scrollIntoView({block:"nearest", inline:"nearest"});
    const [, heading, sub = defaultSubtitle] = pages[section];
    document.title = heading + " · ATL";
    $("title").textContent = heading;
    $("sub").textContent = sub;
    $("refresh").innerHTML = icon("refresh");
  }
  const theme = document.createElement("button");
  let mode = matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light";
  try { mode = localStorage.getItem("atl-theme") || mode; } catch {}
  function applyTheme() {
    document.documentElement.dataset.theme = mode;
    theme.innerHTML = icon(mode === "dark" ? "sun" : "moon");
    theme.title = mode === "dark" ? "라이트 모드" : "다크 모드";
    theme.setAttribute("aria-label", theme.title);
  }
  applyTheme();
  theme.onclick = () => {
    mode = mode === "dark" ? "light" : "dark";
    applyTheme();
    try {localStorage.setItem("atl-theme", mode);} catch {}
  };
  $("actions").prepend(theme);
  function notice(message) {
    $("notice").hidden = !message;
    $("notice").textContent = message || "";
  }
  const stamp = value => value ? new Intl.DateTimeFormat("sv-SE", {
    dateStyle:"short", timeStyle:"short", timeZone:"Asia/Seoul"
  }).format(new Date(value)) : "기록 없음";
  window.atlPortal = {$, icon, navigate, notice, stamp};
})();
