/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import {
  Anthropic,
  APIConnectionError,
  AuthenticationError,
  RateLimitError,
} from '/extlib/anthropic-sdk.js';

const MAX_TOKENS = 64000;
const MAX_CONTINUATIONS = 5;

// Models for which the API can retry a declined request with another model
const MODELS_WITH_FALLBACK = new Set([
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
]);

// Models without the web fetch tool with dynamic filtering
const MODELS_WITH_BASIC_WEB_FETCH = /^claude-(haiku-4|opus-4-5|sonnet-4-5)/;

function buildParams({ model }, messages) {
  const params = {
    model,
    max_tokens:    MAX_TOKENS,
    messages,
    cache_control: { type: 'ephemeral' },
    tools:         [{
      type:               MODELS_WITH_BASIC_WEB_FETCH.test(model) ? 'web_fetch_20250910' : 'web_fetch_20260318',
      name:               'web_fetch',
      max_uses:           5,
      max_content_tokens: 50000,
    }],
  };
  if (MODELS_WITH_FALLBACK.has(model)) {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default';
  }
  return params;
}

// "history" must end with a message of the user. Returns messages to be
// appended to the history. Their contents must be sent back unchanged.
export async function reply(api, history, { signal, onText }) {
  const client = new Anthropic({
    apiKey:                  api.apiKey,
    // The key is the user's own one, and is kept in the background page.
    dangerouslyAllowBrowser: true,
  });
  const added = [];
  for (let i = 0; i < MAX_CONTINUATIONS; i++) {
    const stream = client.beta.messages.stream(buildParams(api, [...history, ...added]), { signal });
    stream.on('text', onText);
    const message = await stream.finalMessage();
    if (message.stop_reason == 'refusal')
      return { refused: true };
    added.push({ role: 'assistant', content: message.content });
    // "pause_turn": the server side tool needs more turns
    if (message.stop_reason != 'pause_turn')
      return { added, truncated: message.stop_reason == 'max_tokens' };
  }
  return { added, truncated: true };
}

export function describeError(error) {
  if (error instanceof AuthenticationError)
    return `${browser.i18n.getMessage('error_authentication')} (${error.message})`;
  if (error instanceof RateLimitError)
    return `${browser.i18n.getMessage('error_rateLimit')} (${error.message})`;
  if (error instanceof APIConnectionError)
    return `${browser.i18n.getMessage('error_connection')} (${error.message})`;
  return error.message || String(error);
}
