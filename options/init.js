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
import * as Constants from '/common/constants.js';
import Options from '/extlib/Options.js';
import '/extlib/l10n.js';

/*const options = */new Options(configs);

function onConfigChanged(key) {
  switch (key) {
    case 'provider':
      document.querySelector('#custom-provider').hidden = configs.provider != Constants.PROVIDER_CUSTOM;
      break;
  }
}

configs.$addObserver(onConfigChanged);

window.addEventListener('DOMContentLoaded', async () => {
  document.documentElement.classList.toggle('rtl', isRTL());
  await configs.$loaded;

  document.querySelector('#summarizePrompt').placeholder = browser.i18n.getMessage('prompt_summarizePage');
  onConfigChanged('provider');

  document.documentElement.classList.add('initialized');
}, { once: true });
