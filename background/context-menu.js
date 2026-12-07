/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import {
  configs
} from '/common/common.js';

import * as Chat from '/common/chat.js';
import * as Constants from '/common/constants.js';

import * as Commands from './commands.js';

// The current state of each item
const mItemsById = {
  [Constants.MENU_ASK]: {
    title:   browser.i18n.getMessage('menu_askGeneric_label'),
    visible: true,
    enabled: true,
  },
  [Constants.MENU_SUMMARIZE]: {
    parentId: Constants.MENU_ASK,
    title:    browser.i18n.getMessage('menu_summarizePage_label'),
    visible:  false,
    enabled:  true,
  },
  [Constants.MENU_SUMMARIZE_IN_PANEL]: {
    parentId: Constants.MENU_ASK,
    title:    browser.i18n.getMessage('menu_summarizePage_label'),
    visible:  false,
    enabled:  true,
  },
  [Constants.MENU_CHOOSE]: {
    parentId: Constants.MENU_ASK,
    title:    browser.i18n.getMessage('menu_chooseChatbot_label'),
    visible:  true,
    enabled:  true,
  },
};

function getCreateParams(id) {
  return {
    id,
    contexts: ['tab'],
    ...mItemsById[id],
  };
}

for (const id of Object.keys(mItemsById)) {
  browser.menus.create(getCreateParams(id));
}

// TST's own context menu, used when it emulates the native context menu.
async function callTSTMenuAPI(type, params) {
  try {
    await browser.runtime.sendMessage(Constants.TST_ID, { type, params });
  }
  catch(_error) {
    // TST is not available
  }
}

export async function createTSTItems() {
  for (const id of Object.keys(mItemsById)) {
    await callTSTMenuAPI('fake-contextMenu-create', getCreateParams(id));
  }
}

function updateItem(id, changes) {
  const item = mItemsById[id];
  if (Object.entries(changes).every(([key, value]) => item[key] === value))
    return [];
  Object.assign(item, changes);
  return [
    browser.menus.update(id, changes),
    callTSTMenuAPI('fake-contextMenu-update', [id, changes]),
  ];
}

async function isMultiselected(tab) {
  if (!tab.highlighted)
    return false;
  const highlightedTabs = await browser.tabs.query({
    windowId:    tab.windowId,
    highlighted: true,
  });
  return highlightedTabs.length > 1;
}

// Updates items for the current configurations and the context tab.
export async function update(tab) {
  await configs.$loaded;
  const provider = Chat.getProvider(configs);
  const showInTab   = configs.summarizeInTabMenu && !!provider;
  const showInPanel = configs.summarizeInPanelMenu && Chat.canSummarizeByURL(Chat.getAPI(configs));
  // Labels tell where the result appears, only when there are two choices.
  const bothShown = showInTab && showInPanel;
  const wanted    = configs.summarizeInTabMenu || configs.summarizeInPanelMenu;
  const enabled = !tab || !!Chat.getPageURL(tab.url);
  // Same to Firefox, the command is available only for a single tab.
  const multiselected = !!tab && await isMultiselected(tab);

  await Promise.all([
    ...updateItem(Constants.MENU_ASK, {
      title: provider ?
        // "&" must be escaped, otherwise it is treated as an access key.
        browser.i18n.getMessage('menu_askProvider_label', provider.name.replace(/&/g, '&&')) :
        browser.i18n.getMessage('menu_askGeneric_label'),
      visible: wanted && !multiselected,
    }),
    ...updateItem(Constants.MENU_SUMMARIZE, {
      title:   browser.i18n.getMessage(bothShown ? 'menu_summarizePageInTab_label' : 'menu_summarizePage_label'),
      visible: showInTab,
      enabled,
    }),
    ...updateItem(Constants.MENU_SUMMARIZE_IN_PANEL, {
      title:   browser.i18n.getMessage(bothShown ? 'menu_summarizePageInPanel_label' : 'menu_summarizePage_label'),
      visible: showInPanel,
      enabled,
    }),
    ...updateItem(Constants.MENU_CHOOSE, {
      visible: !showInTab && !showInPanel,
    }),
  ]);
}

export async function onTSTMenuShown(contextTab) {
  if (!contextTab)
    return;
  // Get the tab again, because TST may not expose all properties of the tab.
  await update(await browser.tabs.get(contextTab.id));
}

export async function onClicked(menuItemId, contextTab) {
  switch (menuItemId) {
    case Constants.MENU_SUMMARIZE:
      if (contextTab)
        await Commands.summarizePage(contextTab.id);
      break;

    case Constants.MENU_SUMMARIZE_IN_PANEL:
      if (contextTab)
        await Commands.summarizePageInPanel(contextTab.id);
      break;

    case Constants.MENU_CHOOSE:
      await browser.runtime.openOptionsPage();
      break;
  }
}

browser.menus.onShown.addListener(async (info, tab) => {
  if (!info.contexts.includes('tab') || !tab)
    return;
  await update(tab);
  browser.menus.refresh();
});

browser.menus.onClicked.addListener((info, tab) => {
  onClicked(info.menuItemId, tab);
});
