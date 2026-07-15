'use strict';

(() => {
  if (window.top !== window || window.__TAB_EDGE_SWITCHER_LOADED__) return;
  window.__TAB_EDGE_SWITCHER_LOADED__ = true;

  const TOP_EDGE_PX = 2;
  const SIDE_EDGE_PX = 3;
  const CLOSE_DELAY_MS = 260;
  const MAX_VISIBLE_TABS = 1000;

  let isFullscreenMode = false;
  let isOpen = false;
  let allTabs = [];
  let filteredTabs = [];
  let selectedIndex = 0;
  let closeTimer = null;
  let fullscreenCheckTimer = null;
  let edgePositionFrame = null;
  let viewportResizeObserver = null;
  let panelHeightLocked = false;

  const host = document.createElement('div');
  host.id = 'tab-edge-switcher-host';
  host.style.cssText = [
    'all: initial',
    'position: fixed',
    'inset: 0 auto auto 0',
    'width: 0',
    'height: 0',
    'z-index: 2147483647',
    'pointer-events: none',
    'display: none'
  ].join(';');

  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    * { box-sizing: border-box; }

    .top-trigger,
    .side-trigger {
      position: fixed;
      z-index: 2147483647;
      pointer-events: auto;
      background: transparent;
    }

    .top-trigger {
      top: 0;
      left: ${SIDE_EDGE_PX}px;
      right: ${SIDE_EDGE_PX}px;
      height: ${TOP_EDGE_PX}px;
      cursor: default;
    }

    .side-trigger {
      top: ${TOP_EDGE_PX}px;
      bottom: 0;
      width: ${SIDE_EDGE_PX}px;
      cursor: pointer;
    }

    .side-trigger.left { left: 0; }
    .side-trigger.right { right: 0; }

    .side-trigger::after {
      content: '';
      position: absolute;
      top: 50%;
      width: 2px;
      height: 58px;
      border-radius: 999px;
      background: rgba(120, 123, 255, 0.78);
      opacity: 0;
      transform: translateY(-50%);
      transition: opacity 110ms ease;
    }

    .side-trigger.left::after { left: 0; }
    .side-trigger.right::after { right: 0; }
    .side-trigger:hover::after { opacity: 1; }

    .panel {
      position: fixed;
      top: ${TOP_EDGE_PX}px;
      left: 50%;
      width: min(580px, calc(100vw - 24px));
      max-height: min(72vh, 680px);
      transform: translate(-50%, -14px) scale(0.985);
      opacity: 0;
      visibility: hidden;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 0 0 17px 17px;
      background: rgba(28, 28, 32, 0.95);
      color: #f6f7fb;
      box-shadow: 0 22px 65px rgba(0, 0, 0, 0.42), 0 2px 10px rgba(0, 0, 0, 0.28);
      backdrop-filter: blur(22px) saturate(145%);
      -webkit-backdrop-filter: blur(22px) saturate(145%);
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      pointer-events: auto;
      transition: opacity 145ms ease, transform 175ms cubic-bezier(.2,.8,.2,1), visibility 0s linear 175ms;
      z-index: 2147483646;
    }

    .panel.open {
      transform: translate(-50%, 0) scale(1);
      opacity: 1;
      visibility: visible;
      transition-delay: 0s;
    }

    .panel.size-locked .list {
      height: calc(100% - 60px);
      max-height: none;
    }

    .header {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 60px;
      padding: 11px 12px 9px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }

    .search-wrap {
      display: flex;
      align-items: center;
      flex: 1;
      min-width: 0;
      height: 39px;
      padding: 0 11px;
      border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 11px;
      background: rgba(255, 255, 255, 0.075);
    }

    .search-icon {
      width: 17px;
      height: 17px;
      flex: none;
      margin-right: 8px;
      opacity: 0.66;
    }

    .search {
      width: 100%;
      min-width: 0;
      border: 0;
      outline: 0;
      background: transparent;
      color: #fff;
      font: 500 14px/1.2 inherit;
    }

    .search::placeholder { color: rgba(255, 255, 255, 0.48); }

    .count {
      min-width: 50px;
      color: rgba(255, 255, 255, 0.55);
      font-size: 12px;
      text-align: right;
      white-space: nowrap;
    }

    .list {
      max-height: calc(min(72vh, 680px) - 60px);
      overflow: auto;
      padding: 7px;
      scrollbar-width: thin;
      scrollbar-color: rgba(255,255,255,.22) transparent;
    }

    .list::-webkit-scrollbar { width: 9px; }
    .list::-webkit-scrollbar-thumb {
      border: 3px solid transparent;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.23);
      background-clip: content-box;
    }

    .tab {
      position: relative;
      display: grid;
      grid-template-columns: 28px minmax(0, 1fr) auto;
      align-items: center;
      gap: 9px;
      min-height: 52px;
      padding: 6px 7px 6px 9px;
      border: 1px solid transparent;
      border-radius: 11px;
      cursor: default;
      user-select: none;
      outline: none;
    }

    .tab:hover,
    .tab.selected {
      border-color: rgba(255, 255, 255, 0.095);
      background: rgba(255, 255, 255, 0.095);
    }

    .tab.active {
      border-color: rgba(139, 142, 255, 0.58);
      background: linear-gradient(90deg, rgba(106, 110, 255, 0.26), rgba(106, 110, 255, 0.10));
      box-shadow: inset 0 0 0 1px rgba(139, 142, 255, 0.11), 0 4px 18px rgba(63, 67, 180, 0.16);
    }

    .tab.active::before {
      content: '';
      position: absolute;
      left: 0;
      top: 9px;
      bottom: 9px;
      width: 4px;
      border-radius: 999px;
      background: #a3a5ff;
      box-shadow: 0 0 12px rgba(139, 142, 255, 0.75);
    }

    .tab.active .title {
      color: #ffffff;
      font-weight: 700;
    }

    .favicon-box {
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.075);
      overflow: hidden;
      color: rgba(255,255,255,.78);
      font-size: 12px;
      font-weight: 700;
    }

    .favicon {
      width: 18px;
      height: 18px;
      object-fit: contain;
    }

    .text { min-width: 0; }

    .title {
      overflow: hidden;
      color: rgba(255, 255, 255, 0.94);
      font-size: 13.5px;
      font-weight: 600;
      line-height: 1.25;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .meta {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      margin-top: 3px;
      color: rgba(255, 255, 255, 0.46);
      font-size: 11.5px;
      line-height: 1.2;
    }

    .domain {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .badge {
      flex: none;
      padding: 1px 5px;
      border-radius: 999px;
      background: rgba(255,255,255,.09);
      color: rgba(255,255,255,.56);
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: .04em;
    }

    .badge.current {
      background: rgba(139, 142, 255, 0.28);
      color: #dfe0ff;
    }

    .close {
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: rgba(255, 255, 255, 0.43);
      cursor: pointer;
      font: 20px/1 system-ui, sans-serif;
      opacity: 0;
      transition: opacity 100ms ease, background 100ms ease, color 100ms ease;
    }

    .tab:hover .close,
    .tab.selected .close,
    .tab.active .close { opacity: 1; }

    .close:hover {
      background: rgba(255, 95, 95, 0.17);
      color: #ffb0b0;
    }

    .google-search {
      margin-top: 5px;
      border-color: rgba(86, 153, 255, 0.19);
      background: rgba(66, 133, 244, 0.08);
      cursor: pointer;
    }

    .google-search:hover,
    .google-search.selected {
      border-color: rgba(86, 153, 255, 0.42);
      background: rgba(66, 133, 244, 0.17);
    }

    .google-icon {
      background: #ffffff;
      color: #4285f4;
      font-size: 17px;
      font-weight: 800;
    }

    .empty,
    .error {
      padding: 28px 18px 20px;
      color: rgba(255, 255, 255, 0.55);
      font-size: 13px;
      text-align: center;
    }

    .error { color: #ffc1c1; }

    @media (prefers-color-scheme: light) {
      .panel {
        border-color: rgba(15, 18, 28, 0.12);
        background: rgba(248, 249, 252, 0.96);
        color: #1d1f26;
        box-shadow: 0 22px 65px rgba(22, 28, 45, 0.22), 0 2px 10px rgba(22, 28, 45, 0.12);
      }
      .header { border-bottom-color: rgba(18, 22, 35, 0.08); }
      .search-wrap { border-color: rgba(18, 22, 35, 0.08); background: rgba(18, 22, 35, 0.055); }
      .search { color: #181b23; }
      .search::placeholder, .count, .meta { color: rgba(18, 22, 35, 0.48); }
      .tab:hover, .tab.selected { border-color: rgba(18, 22, 35, 0.07); background: rgba(18, 22, 35, 0.065); }
      .tab.active {
        border-color: rgba(76, 82, 220, 0.42);
        background: linear-gradient(90deg, rgba(91, 96, 230, 0.18), rgba(91, 96, 230, 0.07));
      }
      .title { color: rgba(18, 22, 35, 0.93); }
      .favicon-box, .badge { background: rgba(18, 22, 35, 0.065); color: rgba(18,22,35,.62); }
      .badge.current { background: rgba(91, 96, 230, 0.16); color: #4d51bd; }
      .close { color: rgba(18,22,35,.42); }
      .empty { color: rgba(18,22,35,.52); }
      .google-search { background: rgba(66, 133, 244, 0.055); }
      .google-search:hover, .google-search.selected { background: rgba(66, 133, 244, 0.12); }
    }
  `;

  const topTrigger = document.createElement('div');
  topTrigger.className = 'top-trigger';
  topTrigger.title = 'Hiện danh sách tab';

  const leftTrigger = document.createElement('div');
  leftTrigger.className = 'side-trigger left';
  leftTrigger.title = 'Chuyển sang tab bên trái';

  const rightTrigger = document.createElement('div');
  rightTrigger.className = 'side-trigger right';
  rightTrigger.title = 'Chuyển sang tab bên phải';

  const panel = document.createElement('section');
  panel.className = 'panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Danh sách tab đang mở');

  const header = document.createElement('div');
  header.className = 'header';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'search-wrap';
  searchWrap.innerHTML = `
    <svg class="search-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m21 21-4.35-4.35m2.35-5.4A7.75 7.75 0 1 1 3.5 11.25a7.75 7.75 0 0 1 15.5 0Z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `;

  const searchInput = document.createElement('input');
  searchInput.className = 'search';
  searchInput.type = 'search';
  searchInput.placeholder = 'Tìm theo tên hoặc địa chỉ trang…';
  searchInput.autocomplete = 'off';
  searchInput.spellcheck = false;
  searchInput.setAttribute('aria-label', 'Tìm tab');
  searchWrap.append(searchInput);

  const count = document.createElement('div');
  count.className = 'count';

  const list = document.createElement('div');
  list.className = 'list';
  list.setAttribute('role', 'listbox');

  header.append(searchWrap, count);
  panel.append(header, list);
  shadow.append(style, topTrigger, leftTrigger, rightTrigger, panel);

  function updateEdgePositions() {
    edgePositionFrame = null;
    if (!isFullscreenMode || !host.isConnected) return;

    // Reset first so the measurement reveals whether Chrome's native scrollbar
    // covers the viewport's physical right edge on this platform.
    rightTrigger.style.right = '0px';
    topTrigger.style.right = `${SIDE_EDGE_PX}px`;

    const contentRight = document.documentElement?.clientWidth || window.innerWidth;
    const triggerRight = rightTrigger.getBoundingClientRect().right;
    const scrollbarInset = Math.max(0, Math.round(triggerRight - contentRight));

    // Keep the 3 px trigger immediately inside the native scrollbar instead of
    // trying to capture clicks through it, which content scripts cannot do.
    rightTrigger.style.right = `${scrollbarInset}px`;
    topTrigger.style.right = `${SIDE_EDGE_PX + scrollbarInset}px`;
  }

  function scheduleEdgePositionUpdate() {
    if (edgePositionFrame) window.cancelAnimationFrame(edgePositionFrame);
    edgePositionFrame = window.requestAnimationFrame(updateEdgePositions);
  }

  function observeViewportLayout() {
    if (viewportResizeObserver || !document.documentElement || typeof ResizeObserver !== 'function') return;
    viewportResizeObserver = new ResizeObserver(scheduleEdgePositionUpdate);
    viewportResizeObserver.observe(document.documentElement);
  }

  function mount() {
    const target = document.documentElement || document.body;
    if (target && !host.isConnected) {
      target.appendChild(host);
      observeViewportLayout();
      scheduleEdgePositionUpdate();
    }
  }

  mount();
  if (!host.isConnected) {
    const observer = new MutationObserver(() => {
      mount();
      if (host.isConnected) observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
  }

  function domainFromUrl(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'file:') return 'Tệp cục bộ';
      return parsed.hostname.replace(/^www\./, '') || parsed.protocol.replace(':', '');
    } catch {
      return url || 'Trang nội bộ';
    }
  }

  function firstLetter(title) {
    const char = (title || '?').trim().charAt(0).toUpperCase();
    return char || '?';
  }

  function currentQuery() {
    return searchInput.value.trim();
  }

  function selectableCount() {
    return filteredTabs.length + (currentQuery() ? 1 : 0);
  }

  function setStatus(message, className = 'empty') {
    list.replaceChildren();
    const el = document.createElement('div');
    el.className = className;
    el.textContent = message;
    list.appendChild(el);
  }

  function updateCount() {
    count.textContent = `${filteredTabs.length}/${allTabs.length} tab`;
  }

  function selectIndex(nextIndex, scroll = true) {
    const total = selectableCount();
    if (!total) {
      selectedIndex = 0;
      return;
    }

    selectedIndex = (nextIndex + total) % total;
    const rows = [...list.querySelectorAll('.tab')];
    rows.forEach((row, index) => row.classList.toggle('selected', index === selectedIndex));

    if (scroll) {
      rows[selectedIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }

  function makeFavicon(tab) {
    const box = document.createElement('div');
    box.className = 'favicon-box';
    box.textContent = firstLetter(tab.title);

    if (tab.favIconUrl) {
      const img = document.createElement('img');
      img.className = 'favicon';
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('load', () => {
        box.textContent = '';
        box.appendChild(img);
      }, { once: true });
      img.src = tab.favIconUrl;
    }

    return box;
  }

  async function activateTab(tabId) {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'ACTIVATE_TAB', tabId });
      if (!response?.ok) throw new Error(response?.error || 'Không thể chuyển tab.');
      closePanel();
    } catch (error) {
      setStatus(error?.message || 'Không thể chuyển tab.', 'error');
    }
  }

  async function closeTab(tabId) {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'CLOSE_TAB', tabId });
      if (!response?.ok) throw new Error(response?.error || 'Không thể đóng tab.');
      allTabs = allTabs.filter((tab) => tab.id !== tabId);
      applyFilter();
    } catch (error) {
      setStatus(error?.message || 'Không thể đóng tab.', 'error');
    }
  }

  async function switchRelativeTab(delta) {
    if (!isFullscreenMode) return;
    try {
      const response = await chrome.runtime.sendMessage({ type: 'SWITCH_RELATIVE_TAB', delta });
      if (!response?.ok) throw new Error(response?.error || 'Không thể chuyển tab.');
      closePanel();
    } catch (error) {
      console.error('Tab Edge Switcher:', error);
    }
  }

  async function openGoogleSearch(query) {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'OPEN_GOOGLE_SEARCH', query });
      if (!response?.ok) throw new Error(response?.error || 'Không thể mở tìm kiếm Google.');
      closePanel();
    } catch (error) {
      setStatus(error?.message || 'Không thể mở tìm kiếm Google.', 'error');
    }
  }

  function makeTabRow(tab, index) {
    const row = document.createElement('div');
    row.className = `tab${tab.active ? ' active' : ''}`;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(tab.active));
    row.tabIndex = -1;

    const text = document.createElement('div');
    text.className = 'text';

    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = tab.title;
    title.title = tab.title;

    const meta = document.createElement('div');
    meta.className = 'meta';

    const domain = document.createElement('span');
    domain.className = 'domain';
    domain.textContent = domainFromUrl(tab.url);
    domain.title = tab.url;
    meta.appendChild(domain);

    if (tab.active) {
      const badge = document.createElement('span');
      badge.className = 'badge current';
      badge.textContent = 'Đang mở';
      meta.appendChild(badge);
    }
    if (tab.pinned) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'Ghim';
      meta.appendChild(badge);
    }
    if (tab.audible) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = tab.muted ? 'Tắt tiếng' : 'Âm thanh';
      meta.appendChild(badge);
    }

    text.append(title, meta);

    const closeButton = document.createElement('button');
    closeButton.className = 'close';
    closeButton.type = 'button';
    closeButton.title = 'Đóng tab';
    closeButton.setAttribute('aria-label', `Đóng ${tab.title}`);
    closeButton.textContent = '×';
    closeButton.addEventListener('click', (event) => {
      event.stopPropagation();
      void closeTab(tab.id);
    });

    row.append(makeFavicon(tab), text, closeButton);
    row.addEventListener('mouseenter', () => selectIndex(index, false));
    row.addEventListener('click', () => void activateTab(tab.id));
    return row;
  }

  function makeGoogleSearchRow(query, index) {
    const row = document.createElement('div');
    row.className = 'tab google-search';
    row.setAttribute('role', 'option');
    row.tabIndex = -1;

    const icon = document.createElement('div');
    icon.className = 'favicon-box google-icon';
    icon.textContent = 'G';

    const text = document.createElement('div');
    text.className = 'text';

    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = `Tìm “${query}” trên Google`;
    title.title = title.textContent;

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = 'Mở kết quả trong một tab mới';

    text.append(title, meta);

    const arrow = document.createElement('div');
    arrow.className = 'close';
    arrow.style.opacity = '1';
    arrow.textContent = '↗';

    row.append(icon, text, arrow);
    row.addEventListener('mouseenter', () => selectIndex(index, false));
    row.addEventListener('click', () => void openGoogleSearch(query));
    return row;
  }

  function lockPanelHeight() {
    if (panelHeightLocked || !isOpen) return;
    window.requestAnimationFrame(() => {
      if (panelHeightLocked || !isOpen) return;
      const height = Math.ceil(panel.getBoundingClientRect().height);
      if (height > 0) {
        panel.style.height = `${height}px`;
        panel.classList.add('size-locked');
        panelHeightLocked = true;
      }
    });
  }

  function renderTabs({ initialLoad = false } = {}) {
    list.replaceChildren();
    const query = currentQuery();
    const fragment = document.createDocumentFragment();

    filteredTabs.slice(0, MAX_VISIBLE_TABS).forEach((tab, index) => {
      fragment.appendChild(makeTabRow(tab, index));
    });

    if (!filteredTabs.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = query ? 'Không tìm thấy tab phù hợp.' : 'Không có tab nào để hiển thị.';
      fragment.appendChild(empty);
    }

    if (query) {
      fragment.appendChild(makeGoogleSearchRow(query, filteredTabs.length));
    }

    list.appendChild(fragment);
    updateCount();

    const activeIndex = filteredTabs.findIndex((tab) => tab.active);
    const preferredIndex = activeIndex >= 0 ? activeIndex : 0;
    selectIndex(preferredIndex, true);

    if (initialLoad) lockPanelHeight();
  }

  function applyFilter() {
    const query = currentQuery().toLocaleLowerCase();
    filteredTabs = query
      ? allTabs.filter((tab) => `${tab.title}\n${tab.url}`.toLocaleLowerCase().includes(query))
      : [...allTabs];
    selectedIndex = 0;
    renderTabs();
  }

  async function loadTabs() {
    setStatus('Đang tải danh sách tab…');
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_TABS' });
      if (!response?.ok) throw new Error(response?.error || 'Không thể đọc danh sách tab.');
      allTabs = Array.isArray(response.tabs) ? response.tabs : [];
      filteredTabs = [...allTabs];
      renderTabs({ initialLoad: true });
    } catch (error) {
      setStatus(error?.message || 'Không thể đọc danh sách tab.', 'error');
      count.textContent = '';
    }
  }

  function clearCloseTimer() {
    if (closeTimer) window.clearTimeout(closeTimer);
    closeTimer = null;
  }

  function resetPanelSize() {
    panelHeightLocked = false;
    panel.classList.remove('size-locked');
    panel.style.height = '';
  }

  function openPanel() {
    clearCloseTimer();
    if (!isFullscreenMode || isOpen) return;
    isOpen = true;
    resetPanelSize();
    panel.classList.add('open');
    searchInput.value = '';
    void loadTabs().then(() => {
      window.requestAnimationFrame(() => searchInput.focus({ preventScroll: true }));
    });
  }

  function closePanel() {
    clearCloseTimer();
    if (!isOpen) return;
    isOpen = false;
    panel.classList.remove('open');
    searchInput.blur();
  }

  function scheduleClose() {
    if (!isOpen || closeTimer) return;
    closeTimer = window.setTimeout(() => {
      closeTimer = null;
      if (!panel.matches(':hover') && !topTrigger.matches(':hover')) closePanel();
    }, CLOSE_DELAY_MS);
  }

  function setFullscreenMode(enabled) {
    isFullscreenMode = Boolean(enabled);
    host.style.display = isFullscreenMode ? 'block' : 'none';
    if (isFullscreenMode) {
      scheduleEdgePositionUpdate();
    } else {
      closePanel();
    }
  }

  async function refreshFullscreenState() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_FULLSCREEN_STATE' });
      if (response?.ok) setFullscreenMode(response.fullscreen);
    } catch {
      setFullscreenMode(false);
    }
  }

  function scheduleFullscreenCheck() {
    if (fullscreenCheckTimer) window.clearTimeout(fullscreenCheckTimer);
    fullscreenCheckTimer = window.setTimeout(() => {
      fullscreenCheckTimer = null;
      void refreshFullscreenState();
    }, 80);
  }

  topTrigger.addEventListener('pointerenter', openPanel);
  topTrigger.addEventListener('pointerleave', scheduleClose);

  leftTrigger.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    void switchRelativeTab(-1);
  });

  rightTrigger.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    void switchRelativeTab(1);
  });

  panel.addEventListener('mouseenter', clearCloseTimer);
  panel.addEventListener('mouseleave', scheduleClose);

  searchInput.addEventListener('input', applyFilter);

  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      selectIndex(selectedIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      selectIndex(selectedIndex - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (selectedIndex < filteredTabs.length) {
        const tab = filteredTabs[selectedIndex];
        if (tab) void activateTab(tab.id);
      } else {
        const query = currentQuery();
        if (query) void openGoogleSearch(query);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closePanel();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen) {
      event.stopPropagation();
      closePanel();
    }
  }, true);

  document.addEventListener('pointerdown', (event) => {
    if (isOpen && !event.composedPath().includes(host)) closePanel();
  }, true);

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'TOGGLE_PANEL') {
      isOpen ? closePanel() : openPanel();
    } else if (message?.type === 'FULLSCREEN_STATE_CHANGED') {
      setFullscreenMode(message.fullscreen);
    }
  });

  window.addEventListener('resize', () => {
    scheduleFullscreenCheck();
    scheduleEdgePositionUpdate();
  }, { passive: true });
  window.addEventListener('focus', scheduleFullscreenCheck, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleFullscreenCheck();
  });

  void refreshFullscreenState();
})();
