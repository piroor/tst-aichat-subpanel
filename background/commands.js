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

import * as Conversations from './conversations.js';

function buildSummarizePrompt(pageURL) {
  const template = configs.summarizePrompt.trim() || browser.i18n.getMessage('prompt_summarizePage');
  return Chat.buildPrompt(template, pageURL);
}

// Starts a new conversation in the sub panel of the window of the tab.
export async function summarizePageInPanel(tabId) {
  await configs.$loaded;
  const tab     = await browser.tabs.get(tabId);
  const pageURL = Chat.getPageURL(tab.url);
  if (!Chat.canSummarizeByURL(Chat.getAPI(configs)) || !pageURL)
    return;

  Conversations.reset(tab.windowId);
  await Conversations.send(tab.windowId, buildSummarizePrompt(pageURL));
}

export async function summarizePage(tabId) {
  await configs.$loaded;
  const tab      = await browser.tabs.get(tabId);
  const provider = Chat.getProvider(configs);
  const pageURL  = Chat.getPageURL(tab.url);
  if (!provider || !pageURL)
    return;

  await browser.tabs.create({
    url:         Chat.buildChatURL(provider, buildSummarizePrompt(pageURL)),
    windowId:    tab.windowId,
    openerTabId: tab.id, // TST attaches the new tab as a child of the page
    active:      true,
  });
}
