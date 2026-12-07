/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import * as Constants from './constants.js';

// Returns { name, url, queryParam } of the chosen chatbot, or null.
export function getProvider({ provider, customName, customURL, customQueryParam }) {
  if (provider != Constants.PROVIDER_CUSTOM) {
    if (!Object.hasOwn(Constants.PROVIDERS, provider))
      return null;
    return {
      queryParam: Constants.DEFAULT_QUERY_PARAM,
      ...Constants.PROVIDERS[provider],
    };
  }

  const url = parseWebURL(customURL.trim());
  if (!url)
    return null;
  return {
    name:       customName.trim() || url.host,
    url:        url.href,
    queryParam: customQueryParam.trim() || Constants.DEFAULT_QUERY_PARAM,
  };
}

function parseWebURL(string) {
  try {
    const url = new URL(string);
    return /^https?:$/.test(url.protocol) ? url : null;
  }
  catch(_error) {
    return null;
  }
}

// Returns the URL to be sent to the chatbot, or null for pages which chatbots
// cannot access. Credentials and the fragment are removed, same to Firefox.
export function getPageURL(tabURL) {
  let url = String(tabURL || '');
  if (url.startsWith('about:reader?'))
    url = new URLSearchParams(url.slice(url.indexOf('?') + 1)).get('url');
  url = parseWebURL(url);
  if (!url)
    return null;
  url.username = '';
  url.password = '';
  url.hash = '';
  return url.href;
}

export function buildPrompt(template, pageURL) {
  const taggedURL = `<pageUrl>${pageURL}</pageUrl>`;
  if (!template.includes(Constants.PAGE_URL_PLACEHOLDER))
    return `${template}\n\n${taggedURL}`;
  return template.replaceAll(Constants.PAGE_URL_PLACEHOLDER, () => taggedURL);
}

export function buildChatURL(provider, prompt) {
  const url = new URL(provider.url);
  url.searchParams.set(provider.queryParam, prompt);
  return url.href;
}
