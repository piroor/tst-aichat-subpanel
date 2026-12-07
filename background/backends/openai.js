/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

// Chat completions API of OpenAI and compatible servers

export async function reply(api, history, { signal, onText }) {
  const headers = { 'Content-Type': 'application/json' };
  if (api.apiKey)
    headers.Authorization = `Bearer ${api.apiKey}`;
  const response = await fetch(`${api.baseURL}/chat/completions`, {
    method: 'POST',
    headers,
    body:   JSON.stringify({
      model:    api.model,
      messages: history,
      stream:   true,
    }),
    signal,
  });
  if (!response.ok)
    throw new Error(`${response.status} ${(await response.text()).slice(0, 500)}`);

  let text = '';
  let truncated = false;
  let buffer = '';
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done)
      break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:'))
        continue;
      const data = line.slice(5).trim();
      if (!data || data == '[DONE]')
        continue;
      const choice = JSON.parse(data).choices?.[0];
      const delta = choice?.delta?.content;
      if (delta) {
        text += delta;
        onText(delta);
      }
      if (choice?.finish_reason == 'length')
        truncated = true;
    }
  }
  return { added: [{ role: 'assistant', content: text }], truncated };
}

export function describeError(error) {
  if (error instanceof TypeError)
    return `${browser.i18n.getMessage('error_connection')} (${error.message})`;
  return error.message || String(error);
}
