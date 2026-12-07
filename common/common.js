/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import Configs from '/extlib/Configs.js';

const RTL_LANGUAGES = new Set([
  'ar',
  'he',
  'fa',
  'ur',
  'ps',
  'sd',
  'ckb',
  'prs',
  'rhg',
]);

export function isRTL() {
  const lang = (
    navigator.language ||
    navigator.userLanguage ||
    ''
  ).split('-')[0];
  return RTL_LANGUAGES.has(lang);
}

export const configs = new Configs({
  // Nothing is chosen by default, because page URLs are sent to the chosen service.
  provider: '',

  customName:       '',
  customURL:        '',
  customQueryParam: 'q',

  // empty = the default prompt of the current locale
  summarizePrompt: '',

  debug: false,
}, {
  localKeys: [
    'debug',
  ]
});
