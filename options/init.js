/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import {
  configs,
  isRTL,
} from '/common/common.js';
import * as Chat from '/common/chat.js';
import * as Constants from '/common/constants.js';
import Options from '/extlib/Options.js';
import '/extlib/l10n.js';

/*const options = */new Options(configs);

function onConfigChanged(key) {
  switch (key) {
    case 'provider':
      document.querySelector('#custom-provider').hidden = configs.provider != Constants.PROVIDER_CUSTOM;
      break;

    case 'apiProvider':
      document.querySelector('#api-claude').hidden = configs.apiProvider != Constants.API_CLAUDE;
      document.querySelector('#api-openai').hidden = configs.apiProvider != Constants.API_OPENAI;
      break;

    case 'openaiBaseURL':
      updatePermissionStatus();
      break;
  }
}

// Match patterns cannot include port numbers.
function getOriginPattern() {
  const url = Chat.parseWebURL(document.querySelector('#openaiBaseURL').value.trim());
  return url && `${url.protocol}//${url.hostname}/*`;
}

async function updatePermissionStatus() {
  const origin  = getOriginPattern();
  const granted = !!origin && await browser.permissions.contains({ origins: [origin] });
  document.querySelector('#openai-permission').disabled = !origin || granted;
  document.querySelector('#openai-permission-status').textContent = granted ? browser.i18n.getMessage('config_openaiPermission_granted') : '';
}

configs.$addObserver(onConfigChanged);

window.addEventListener('DOMContentLoaded', async () => {
  document.documentElement.classList.toggle('rtl', isRTL());
  await configs.$loaded;

  document.querySelector('#summarizePrompt').placeholder = browser.i18n.getMessage('prompt_summarizePage');
  onConfigChanged('provider');
  onConfigChanged('apiProvider');

  // "permissions.request()" must be called directly from a user operation.
  document.querySelector('#openai-permission').addEventListener('click', () => {
    const origin = getOriginPattern();
    if (origin)
      browser.permissions.request({ origins: [origin] }).then(updatePermissionStatus);
  });
  document.querySelector('#openaiBaseURL').addEventListener('input', updatePermissionStatus);
  // fields are filled after "configs.$loaded"
  setTimeout(updatePermissionStatus, 0);

  document.documentElement.classList.add('initialized');
}, { once: true });
