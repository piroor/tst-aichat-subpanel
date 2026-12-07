/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import {
  configs
} from '/common/common.js';

import * as Constants from '/common/constants.js';

import * as ContextMenu from './context-menu.js';
import * as Conversations from './conversations.js';

async function registerToTST() {
  try {
    await browser.runtime.sendMessage(Constants.TST_ID, {
      type:           'register-self',
      name:           browser.i18n.getMessage('extensionName'),
      icons:          browser.runtime.getManifest().icons,
      listeningTypes: [
        'wait-for-shutdown',
        'fake-contextMenu-shown',
        'fake-contextMenu-click',
      ],
      subPanel: {
        title: browser.i18n.getMessage('subpanelName'),
        url:   `moz-extension://${location.host}/panel/panel.html`,
      },
    });
  }
  catch(_error) {
    // TST is not available
    return;
  }
  await ContextMenu.createTSTItems();
}

const promisedUnloaded = new Promise((resolve, _reject) => {
  // See also: https://github.com/piroor/treestyletab/issues/2313
  window.addEventListener('beforeunload', () => resolve(true));
});

browser.runtime.onMessageExternal.addListener((message, sender) => {
  if (sender.id != Constants.TST_ID)
    return;

  switch (message && message.type) {
    case 'ready':
      registerToTST();
      break;

    case 'wait-for-shutdown':
      return promisedUnloaded;

    case 'fake-contextMenu-shown':
      return ContextMenu.onTSTMenuShown(message.tab);

    case 'fake-contextMenu-click':
      return ContextMenu.onClicked(message.info.menuItemId, message.tab);
  }
});

configs.$loaded.then(() => {
  registerToTST();
  ContextMenu.update();

  configs.$addObserver(() => {
    ContextMenu.update();
    Conversations.onConfigChanged();
  });
});
