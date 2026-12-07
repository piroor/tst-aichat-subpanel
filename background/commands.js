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

export async function summarizePage(tabId) {
  await configs.$loaded;
  const tab      = await browser.tabs.get(tabId);
  const provider = Chat.getProvider(configs);
  const pageURL  = Chat.getPageURL(tab.url);
  if (!provider || !pageURL)
    return;

  const template = configs.summarizePrompt.trim() || browser.i18n.getMessage('prompt_summarizePage');
  await browser.tabs.create({
    url:         Chat.buildChatURL(provider, Chat.buildPrompt(template, pageURL)),
    windowId:    tab.windowId,
    openerTabId: tab.id, // TST attaches the new tab as a child of the page
    active:      true,
  });
}
