'use strict';

function senderWindowId(sender) {
  return Number.isInteger(sender?.tab?.windowId) ? sender.tab.windowId : undefined;
}

async function getTabs(windowId) {
  const query = Number.isInteger(windowId) ? { windowId } : { currentWindow: true };
  const tabs = await chrome.tabs.query(query);
  return tabs
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((tab) => ({
      id: tab.id,
      windowId: tab.windowId,
      index: tab.index,
      title: tab.title || 'Tab không có tiêu đề',
      url: tab.url || '',
      favIconUrl: tab.favIconUrl || '',
      active: Boolean(tab.active),
      pinned: Boolean(tab.pinned),
      audible: Boolean(tab.audible),
      muted: Boolean(tab.mutedInfo?.muted)
    }));
}

async function getFullscreenState(windowId) {
  const targetWindow = Number.isInteger(windowId)
    ? await chrome.windows.get(windowId)
    : await chrome.windows.getCurrent();
  return {
    ok: true,
    fullscreen: targetWindow.state === 'fullscreen',
    windowId: targetWindow.id
  };
}

async function activateTab(tabId) {
  const tab = await chrome.tabs.get(tabId);
  await chrome.tabs.update(tabId, { active: true });
  if (typeof tab.windowId === 'number') {
    await chrome.windows.update(tab.windowId, { focused: true });
  }
  return { ok: true };
}

async function closeTab(tabId) {
  await chrome.tabs.remove(tabId);
  return { ok: true };
}

async function switchRelativeTab(windowId, delta) {
  const tabs = await chrome.tabs.query({ windowId });
  const orderedTabs = tabs.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  if (!orderedTabs.length) return { ok: false, error: 'Không có tab để chuyển.' };

  const activeIndex = orderedTabs.findIndex((tab) => tab.active);
  const currentIndex = activeIndex >= 0 ? activeIndex : 0;
  const targetIndex = (currentIndex + delta + orderedTabs.length) % orderedTabs.length;
  const targetTab = orderedTabs[targetIndex];

  if (!targetTab?.id) return { ok: false, error: 'Không tìm thấy tab đích.' };
  return activateTab(targetTab.id);
}

async function openGoogleSearch(query, windowId, sourceTabIndex) {
  const normalizedQuery = String(query || '').trim();
  if (!normalizedQuery) return { ok: false, error: 'Nội dung tìm kiếm đang trống.' };

  const createProperties = {
    windowId,
    active: true,
    url: `https://www.google.com/search?q=${encodeURIComponent(normalizedQuery)}`
  };

  if (Number.isInteger(sourceTabIndex)) {
    createProperties.index = sourceTabIndex + 1;
  }

  await chrome.tabs.create(createProperties);
  return { ok: true };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handle = async () => {
    const windowId = senderWindowId(sender);

    switch (message?.type) {
      case 'GET_TABS':
        return { ok: true, tabs: await getTabs(windowId) };
      case 'GET_FULLSCREEN_STATE':
        return getFullscreenState(windowId);
      case 'ACTIVATE_TAB':
        return activateTab(Number(message.tabId));
      case 'CLOSE_TAB':
        return closeTab(Number(message.tabId));
      case 'SWITCH_RELATIVE_TAB':
        if (!Number.isInteger(windowId)) throw new Error('Không xác định được cửa sổ Chrome hiện tại.');
        return switchRelativeTab(windowId, Number(message.delta) < 0 ? -1 : 1);
      case 'OPEN_GOOGLE_SEARCH':
        if (!Number.isInteger(windowId)) throw new Error('Không xác định được cửa sổ Chrome hiện tại.');
        return openGoogleSearch(message.query, windowId, sender?.tab?.index);
      default:
        return { ok: false, error: 'Yêu cầu không được hỗ trợ.' };
    }
  };

  handle()
    .then(sendResponse)
    .catch((error) => {
      console.error('Tab Edge Switcher:', error);
      sendResponse({ ok: false, error: error?.message || String(error) });
    });

  return true;
});

async function broadcastFullscreenState(windowInfo) {
  if (!Number.isInteger(windowInfo?.id)) return;
  const tabs = await chrome.tabs.query({ windowId: windowInfo.id });
  const message = {
    type: 'FULLSCREEN_STATE_CHANGED',
    fullscreen: windowInfo.state === 'fullscreen'
  };

  await Promise.allSettled(
    tabs
      .filter((tab) => Number.isInteger(tab.id))
      .map((tab) => chrome.tabs.sendMessage(tab.id, message))
  );
}

chrome.windows.onBoundsChanged.addListener((windowInfo) => {
  void broadcastFullscreenState(windowInfo);
});

async function sendToggleToActiveTab() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) return;

  try {
    const windowInfo = await chrome.windows.get(activeTab.windowId);
    if (windowInfo.state !== 'fullscreen') return;
    await chrome.tabs.sendMessage(activeTab.id, { type: 'TOGGLE_PANEL' });
  } catch (error) {
    // Chrome blocks content scripts on chrome:// pages, the Web Store, and some internal pages.
    console.debug('Tab Edge Switcher cannot run on this page:', error?.message || error);
  }
}

chrome.action.onClicked.addListener(() => {
  void sendToggleToActiveTab();
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-tab-edge') {
    void sendToggleToActiveTab();
  }
});
