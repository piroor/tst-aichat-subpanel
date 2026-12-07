/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

// Renders Markdown of replies, which are untrusted. HTML strings are never
// generated: elements are created one by one from the parsed tokens, so only
// elements listed here can appear.
// * HTML in the source is shown as text.
// * Images are never loaded, because their URLs can carry information of the
//   conversation to other servers. They are shown as links.
// * Only "http:" and "https:" URLs become links.

import { marked } from '/extlib/marked.js';

import * as Chat from '/common/chat.js';

function element(name, ...children) {
  const node = document.createElement(name);
  node.append(...children);
  return node;
}

function renderLink(href, children) {
  const url = Chat.parseWebURL(href);
  if (!url)
    return [...children, ` (${href})`];
  const link = element('a', ...children);
  link.href = url.href;
  link.title = url.href; // to show the actual destination
  link.rel = 'noreferrer';
  return [link];
}

function renderList(token) {
  const list = document.createElement(token.ordered ? 'ol' : 'ul');
  if (token.ordered && token.start > 1)
    list.start = token.start;
  list.append(...token.items.map(item => element('li', ...renderTokens(item.tokens))));
  return list;
}

function renderTable(token) {
  const row = (cells, name) => element('tr', ...cells.map(cell => {
    const node = element(name, ...renderTokens(cell.tokens));
    if (cell.align)
      node.style.textAlign = cell.align;
    return node;
  }));
  const wrapper = element('div', element('table',
                                         element('thead', row(token.header, 'th')),
                                         element('tbody', ...token.rows.map(cells => row(cells, 'td')))));
  wrapper.className = 'table'; // to scroll wide tables
  return wrapper;
}

// returns an array of nodes and strings
function renderToken(token) {
  switch (token.type) {
    case 'space':
    case 'def':
      return [];

    case 'paragraph':
      return [element('p', ...renderTokens(token.tokens))];

    case 'heading':
      return [element(`h${token.depth}`, ...renderTokens(token.tokens))];

    case 'blockquote':
      return [element('blockquote', ...renderTokens(token.tokens))];

    case 'code':
      return [element('pre', element('code', token.text))];

    case 'codespan':
      return [element('code', token.text)];

    case 'list':
      return [renderList(token)];

    case 'table':
      return [renderTable(token)];

    case 'hr':
      return [document.createElement('hr')];

    case 'br':
      return [document.createElement('br')];

    case 'strong':
      return [element('strong', ...renderTokens(token.tokens))];

    case 'em':
      return [element('em', ...renderTokens(token.tokens))];

    case 'del':
      return [element('del', ...renderTokens(token.tokens))];

    case 'checkbox':
      return [token.checked ? '☑ ' : '☐ '];

    case 'link':
      return renderLink(token.href, renderTokens(token.tokens));

    case 'image':
      return renderLink(token.href, [token.text || token.href]);

    case 'text':
      return token.tokens ? renderTokens(token.tokens) : [token.text];

    case 'escape':
      return [token.text];

    default: // including "html"
      return [token.raw];
  }
}

function renderTokens(tokens) {
  return tokens.flatMap(renderToken);
}

export function render(container, source) {
  try {
    container.replaceChildren(...renderTokens(marked.lexer(source, { gfm: true, breaks: true })));
  }
  catch(error) {
    console.error(error);
    container.textContent = source;
  }
}
