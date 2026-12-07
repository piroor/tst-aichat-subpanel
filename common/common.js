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

  // which context menu items to summarize the page are shown
  summarizeInTabMenu:   true,
  summarizeInPanelMenu: true,

  // for the chat in the sub panel
  apiProvider: '',

  claudeAPIKey: '',
  claudeModel:  'claude-opus-5-5',

  openaiBaseURL: '',
  openaiAPIKey:  '',
  openaiModel:   '',

  debug: false,
}, {
  localKeys: [
    // API keys must not be synchronized
    'claudeAPIKey',
    'openaiAPIKey',
    'debug',
  ]
});
