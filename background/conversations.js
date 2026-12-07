/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

// Conversations shown in sub panels, one for each window. They are kept only in
// memory. API keys stay in the background page and are never sent to panels.

import {
  configs
} from '/common/common.js';

import * as Chat from '/common/chat.js';
import * as Constants from '/common/constants.js';

import * as Claude from './backends/claude.js';
import * as OpenAI from './backends/openai.js';

const BACKENDS = {
  [Constants.API_CLAUDE]: Claude,
  [Constants.API_OPENAI]: OpenAI,
};

const NOTIFY_INTERVAL_MSEC = 50;

const mConversations = new Map();
const mPorts = new Map(); // port => window ID

function createConversation() {
  return {
    backendKey:      null,
    history:         [],   // messages sent to the API
    items:           [],   // messages shown in the panel: { role, text }
    abortController: null, // exists while waiting for a reply
    notifyTimer:     null,
  };
}

function getConversation(windowId) {
  if (!mConversations.has(windowId))
    mConversations.set(windowId, createConversation());
  return mConversations.get(windowId);
}

function getState(windowId) {
  const conversation = getConversation(windowId);
  const api = Chat.getAPI(configs);
  return {
    type:       Constants.NOTIFY_PANEL_STATE,
    configured: !!api,
    model:      api?.model || '',
    items:      conversation.items,
    busy:       !!conversation.abortController,
  };
}

function notify(windowId) {
  const state = getState(windowId);
  for (const [port, portWindowId] of mPorts) {
    if (portWindowId == windowId)
      port.postMessage(state);
  }
}

// reduces messages while streaming
function reserveNotify(windowId) {
  const conversation = getConversation(windowId);
  if (conversation.notifyTimer)
    return;
  conversation.notifyTimer = setTimeout(() => {
    conversation.notifyTimer = null;
    notify(windowId);
  }, NOTIFY_INTERVAL_MSEC);
}

export function stop(windowId) {
  mConversations.get(windowId)?.abortController?.abort();
}

export function reset(windowId) {
  stop(windowId);
  mConversations.set(windowId, createConversation());
  notify(windowId);
}

export async function send(windowId, text) {
  await configs.$loaded;
  const api = Chat.getAPI(configs);
  let conversation = getConversation(windowId);
  if (!api || !text.trim() || conversation.abortController)
    return;

  // Histories cannot be shared between different APIs or models.
  const backendKey = JSON.stringify([api.type, api.model, api.baseURL]);
  if (conversation.backendKey && conversation.backendKey != backendKey) {
    reset(windowId);
    conversation = getConversation(windowId);
  }
  conversation.backendKey = backendKey;

  const backend = BACKENDS[api.type];
  const userMessage = { role: 'user', content: text };
  const replyItem = { role: 'assistant', text: '' };
  conversation.items.push({ role: 'user', text }, replyItem);
  const abortController = conversation.abortController = new AbortController();
  notify(windowId);

  const addNotice = notice => conversation.items.push({ role: 'notice', text: notice });
  try {
    const result = await backend.reply(api, [...conversation.history, userMessage], {
      signal: abortController.signal,
      onText: delta => {
        replyItem.text += delta;
        reserveNotify(windowId);
      },
    });
    // The history is updated only with completed turns.
    if (result.refused) {
      addNotice(browser.i18n.getMessage('panel_refused'));
    }
    else {
      conversation.history.push(userMessage, ...result.added);
      if (result.truncated)
        addNotice(browser.i18n.getMessage('panel_truncated'));
    }
  }
  catch(error) {
    if (abortController.signal.aborted) {
      addNotice(browser.i18n.getMessage('panel_stopped'));
    }
    else {
      console.error(error);
      addNotice(backend.describeError(error));
    }
  }
  conversation.abortController = null;
  // the conversation may be already reset
  if (mConversations.get(windowId) == conversation)
    notify(windowId);
}

export function onConfigChanged() {
  for (const windowId of new Set(mPorts.values())) {
    notify(windowId);
  }
}

browser.runtime.onConnect.addListener(port => {
  const url = new URL(port.sender.url);
  if (port.name != Constants.PANEL_PORT_NAME ||
      url.host != location.host ||
      url.pathname != '/panel/panel.html')
    return;

  const windowId = parseInt(url.searchParams.get('windowId'));
  mPorts.set(port, windowId);
  port.onDisconnect.addListener(() => mPorts.delete(port));
  port.onMessage.addListener(message => {
    switch (message.type) {
      case Constants.PANEL_SEND:
        send(windowId, message.text);
        break;

      case Constants.PANEL_STOP:
        stop(windowId);
        break;

      case Constants.PANEL_RESET:
        reset(windowId);
        break;

      case Constants.PANEL_OPEN_LINK:
        if (Chat.parseWebURL(message.url))
          browser.tabs.create({ url: message.url, windowId });
        break;

      case Constants.PANEL_OPEN_OPTIONS:
        browser.runtime.openOptionsPage();
        break;
    }
  });
  configs.$loaded.then(() => port.postMessage(getState(windowId)));
});

browser.windows.onRemoved.addListener(windowId => {
  stop(windowId);
  mConversations.delete(windowId);
});
