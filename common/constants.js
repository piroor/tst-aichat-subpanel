/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

export const TST_ID = 'treestyletab@piro.sakura.ne.jp';

export const PROVIDER_CUSTOM = 'custom';

// These follow "chatProviders" of Firefox's GenAI.sys.mjs. Google Gemini is not
// listed, because Firefox passes the prompt to it with a request header.
export const PROVIDERS = {
  claude: {
    name: 'Anthropic Claude',
    url:  'https://claude.ai/new',
  },
  chatgpt: {
    name: 'ChatGPT',
    url:  'https://chatgpt.com',
  },
  copilot: {
    name: 'Copilot',
    url:  'https://copilot.microsoft.com/',
  },
  huggingchat: {
    name: 'HuggingChat',
    url:  'https://huggingface.co/chat',
  },
  lechat: {
    name: 'Mistral Vibe',
    url:  'https://chat.mistral.ai/chat',
  },
};

export const DEFAULT_QUERY_PARAM = 'q';

export const PAGE_URL_PLACEHOLDER = '%pageUrl%';

export const MENU_ASK       = 'ask';
export const MENU_SUMMARIZE = 'summarize';
export const MENU_CHOOSE    = 'choose';
export const MENU_SUMMARIZE_IN_PANEL = 'summarize-in-panel';

export const API_CLAUDE = 'claude';
export const API_OPENAI = 'openai';

// the connection and messages between the sub panel and the background page
export const PANEL_PORT_NAME = 'panel';

export const PANEL_SEND         = 'send';
export const PANEL_STOP         = 'stop';
export const PANEL_RESET        = 'reset';
export const PANEL_OPEN_OPTIONS = 'open-options';
export const PANEL_OPEN_LINK    = 'open-link';
export const NOTIFY_PANEL_STATE = 'state';
