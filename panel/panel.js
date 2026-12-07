/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import * as Constants from '/common/constants.js';

import * as Markdown from './markdown.js';

const $ = selector => document.querySelector(selector);
const t = key => browser.i18n.getMessage(key);

let mBusy = false;
const mRenderedSources = new WeakMap(); // node => rendered source

// A sub panel cannot receive "runtime.sendMessage()" of the background page.
const mPort = browser.runtime.connect({ name: Constants.PANEL_PORT_NAME });
mPort.onMessage.addListener(message => {
  if (message.type == Constants.NOTIFY_PANEL_STATE)
    render(message);
});

function render({ configured, model, items, busy }) {
  $('#not-configured').hidden = configured;
  $('#chat').hidden = !configured;
  mBusy = busy;
  $('#model').textContent = model;
  $('#submit').textContent = t(busy ? 'panel_stop' : 'panel_send');

  const container = $('#messages');
  const atBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 8;
  items.forEach((item, index) => {
    const node = container.children[index] || container.appendChild(document.createElement('div'));
    const waiting = busy && !item.text && item.role == 'assistant' && index == items.length - 1;
    node.className = `message ${waiting ? 'notice' : item.role}`;
    const text = waiting ? t('panel_waiting') : item.text;
    // Only replies are treated as Markdown.
    const isMarkdown = !waiting && item.role == 'assistant';
    const source = `${isMarkdown}:${text}`;
    if (mRenderedSources.get(node) == source)
      return;
    mRenderedSources.set(node, source);
    if (isMarkdown)
      Markdown.render(node, text);
    else
      node.textContent = text;
  });
  while (container.children.length > items.length) {
    container.lastChild.remove();
  }
  if (atBottom)
    container.scrollTop = container.scrollHeight;
}

function submit() {
  const input = $('#input');
  if (!input.value.trim())
    return;
  mPort.postMessage({ type: Constants.PANEL_SEND, text: input.value });
  input.value = '';
}

$('#not-configured-message').textContent = t('panel_notConfigured');
$('#open-options').textContent = t('panel_openOptions');
$('#reset').textContent = t('panel_reset');
$('#input').placeholder = t('panel_input_placeholder');

$('#open-options').addEventListener('click', () => mPort.postMessage({ type: Constants.PANEL_OPEN_OPTIONS }));
$('#reset').addEventListener('click', () => mPort.postMessage({ type: Constants.PANEL_RESET }));

// Links are opened in tabs by the background page, not in the sub panel.
function onLinkClick(event) {
  const link = event.target.closest('a[href]');
  if (!link || event.button > 1)
    return;
  event.preventDefault();
  mPort.postMessage({ type: Constants.PANEL_OPEN_LINK, url: link.href });
}
$('#messages').addEventListener('click', onLinkClick);
$('#messages').addEventListener('auxclick', onLinkClick); // middle click

$('#form').addEventListener('submit', event => {
  event.preventDefault();
  if (mBusy)
    mPort.postMessage({ type: Constants.PANEL_STOP });
  else
    submit();
});

$('#input').addEventListener('keydown', event => {
  // "isComposing": Enter committing a conversion of IME must not send the text.
  if (event.key != 'Enter' || event.shiftKey || event.isComposing)
    return;
  event.preventDefault();
  if (!mBusy)
    submit();
});
