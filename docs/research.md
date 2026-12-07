# Research notes: an "Ask AI chatbot" helper for Tree Style Tab

Notes taken while investigating whether Tree Style Tab (TST) can support the
"Ask <chatbot>" item of Firefox's tab context menu, and whether a helper
extension using TST's sub panel can host a chatbot. Facts below were checked on
2026-12-06/07 against Firefox 161 (Windows, headless, temporary profiles) and the
sources of Firefox (`mozilla-firefox/firefox`, `main`) and TST (`trunk`).
Items marked "unverified" were not tested.

Status on 2026-12-07: the base feature (open the chatbot in a new tab) is
implemented, see section 7. Ways to show the chatbot beside the page are
compared in section 6; none of them is implemented yet.

## 1. How Firefox implements the feature

Source: `browser/components/genai/GenAI.sys.mjs` (`buildTabMenu`,
`buildTabSummarizeItem`, `buildAskChatMenu`, `handleAskChat`) and
`browser/base/content/main-popupset.inc.xhtml` (`#context_askChat` submenu and
the flat `#context_askChatSummarize` item of the alternate layout).

* The chatbot is **not called via an API**. `browser.ml.chat.provider` holds the
  **URL of the chatbot's web page** (candidates from `browser.ml.chat.providers`:
  `claude,chatgpt,gemini,huggingchat,lechat`).
* On click, Firefox builds a prompt (page URL + a translated template such as
  `genai-prompts-summarize-page`), then loads the provider URL:
  * default: prompt in the `?q=` query parameter (`queryParam` of the provider);
  * some providers: prompt in a request header (`header`);
  * providers with `supportAutoSubmit` (ChatGPT, Claude): the URL stays short and
    the prompt is typed into the page's textarea and submitted by
    `setupAutoSubmit` (to avoid 431 errors by long URLs with cookies).
* The page is shown in the sidebar (`viewGenaiChatSidebar`, when
  `browser.ml.chat.sidebar` is true) or in a new tab.
* The menu label comes from `genai-menu-ask-provider-2` ("Ask { $provider }");
  shown only when `browser.ml.chat.page` etc. allow it and exactly one tab is
  the context (`isSingleTab`).
* None of the prefs (`browser.ml.chat.*`) can be read from WebExtensions, and
  there is no WebExtensions API for this feature. (Similar to Tab Notes:
  https://bugzilla.mozilla.org/show_bug.cgi?id=2009309 , where Mozilla said it
  is premature to expose an API.)

Consequence: a helper cannot know the user's chosen provider; it needs its own
settings (provider name + URL + prompt template).

## 2. TST sub panel API

Docs: https://github.com/piroor/treestyletab/wiki/SubPanel-API ,
reference implementation: https://github.com/piroor/tst-bookmarks-subpanel
(MV2; permissions only `bookmarks`, `browserSettings`, `storage`).

* Register with `register-self` (to TST's ID) including
  `subPanel: { title, url, initialHeight?, fixedHeight? }`. One sub panel per
  extension. Listen `wait-for-shutdown` so that the panel is removed on
  uninstall.
* TST loads the URL into an `<iframe>` in its sidebar
  (`webextensions/sidebar/subpanel.js` of TST).
* **The URL must belong to the registering extension.** TST checks it
  (`webextensions/common/tst-api.js`, around the handling of `register-self`):
  otherwise it becomes `about:blank?error=invalid-origin`. So an external
  `https:` URL cannot be given directly; the panel page of this extension must
  embed it by a nested `<iframe>`.
* The wiki says the panel page must be listed in `web_accessible_resources`
  (the bookmarks helper's master manifest does not have it; unverified which is
  right in practice, listing it is safe).
* The panel cannot access TST's frame (same origin policy); only a limited
  WebExtensions API is available. Context menus on the panel need TST's fake
  context menu API (and `browserSettings.contextMenuShowEvent = 'mouseup'` on
  macOS/Linux).
* Unverified: whether TST has an API to open/switch the sub panel
  programmatically (not documented in the wiki pages read).

## 3. Embedding experiment (the main finding)

Experiment code: `experiments/embedding/` (a test extension and two Node
drivers; they use the launcher of TST's tests, `tests/lib/firefox.js`, passed as
an argument). Structure: `host.html` (plays TST's sidebar) > `panel.html`
(plays the sub panel) > `<iframe>` of each site.

### 3.1 Without touching headers: all chatbots refuse embedding

| Site | Refusing header seen |
|---|---|
| chatgpt.com | `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self' chrome-extension://…` (3 extension IDs) |
| claude.ai (/login) | `frame-ancestors 'self'` |
| gemini.google.com | `X-Frame-Options: DENY` |
| huggingface.co/chat | `frame-ancestors https://huggingface.co` |
| chat.mistral.ai | `X-Frame-Options: DENY`, `frame-ancestors 'none'` |
| copilot.com | `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'` |

Firefox shows `about:neterror?e=cspBlocked` / `e=xfoBlocked` in the frames.
Controls: example.com embeds; github.com refuses.

### 3.2 With `webRequest` blocking and the refusing headers removed: all load

With permissions `webRequest`, `webRequestBlocking`, `<all_urls>` and an
`onHeadersReceived` listener (`types: ['sub_frame']`, filtering by the
`documentUrl` of the panel) removing `X-Frame-Options` and
`Content-Security-Policy`, all of ChatGPT, Claude (with a Cloudflare turnstile
frame), Gemini, Hugging Face, Mistral and Copilot were loaded as frames
(checked by the document URIs of the browsing contexts).

**Not verified**: appearance and usability of the pages in a narrow sub panel,
login flows, typing/auto-submit into the textarea, Cloudflare/bot challenges
over time.

### 3.3 Cookies

A cookie set on `httpbin.org` as a top level page was **visible from
`httpbin.org` embedded in the extension's page** (the cookie was not
partitioned), with `<all_urls>` granted. So existing logins are likely to carry
over. Not tested with real chatbot logins, nor without the host permission.

Limitations of this experiment:

* `host.html`, which played TST's sidebar, belongs to the same extension as the
  panel. In real use an ancestor frame belongs to another extension (TST). Whether
  header removal and cookies behave the same then is unverified.
* Only one cookie of one site was tested. Real session cookies of chatbots,
  including ones with `SameSite`, are unverified.
* The test extension removes the whole CSP, and chooses requests by `strip=1` in
  the URL of the parent document. Do not reuse it as is.

### 3.4 Cautions for a real implementation

* Removing the whole `Content-Security-Policy` header also drops the site's other
  protections (XSS etc.). Remove only the `frame-ancestors` directive (and
  `X-Frame-Options`), only for sub frames of this extension's panel page.
* It requires a very strong permission (`<all_urls>` + blocking
  `webRequest`) and works against the sites' intent; consider making it opt-in
  (optional permission requested from the options page) and explaining it.
* Sites may change their headers / bot checks at any time.

## 4. Proposed design

1. **Base (no strong permissions)**: a context menu item "Ask <name>" for tabs
   (`menus` with `contexts: ['tab']` for the native tab bar; TST's fake context
   menu API / `contextMenu-*` messages for TST's sidebar). On click, open the
   chatbot URL with the prompt in a new tab (`?q=`), like Firefox without the
   sidebar. Needs `menus`, `tabs`, `storage`.
   * Settings: provider name, URL, query parameter, prompt templates
     (summarize page etc.). Provide defaults for ChatGPT, Claude, Gemini,
     Hugging Face Chat, Le Chat (see `browser.ml.chat.providers` in Firefox for
     parameter names; verify each provider's `?q=` support).
   * Labels: follow Firefox's `genai-menu-ask-provider-2` ("Ask { $provider }")
     and `genai-menu-summarize-*` translations (see the `firefox-l10n`
     repository, `browser/browser/genai.ftl`).
2. **Optional**: sub panel (`register-self` with `subPanel`) embedding the
   chatbot page in the panel page, enabled by an optional permission for
   `<all_urls>` / `webRequestBlocking`, as in section 3.2/3.4. The
   auto-submit that types into the page needs a content script; it is fragile
   and can be left for later.
3. Out of scope: Firefox's own sidebar chatbot, the smart window, onboarding and
   telemetry (privileged APIs).

## 5. Can a service detect that it is embedded?

Yes, and it should be assumed that this cannot be hidden. This is from knowledge
of web standards; request headers were not recorded in the experiment.

* Firefox normally sends `Sec-Fetch-Dest: iframe` for loading in a frame. The
  server receives it before the extension removes any response header.
* A script in the page can check `window.top !== window.self`, even though it
  cannot read the parent.
* These services refuse embedding, so a framed instance suggests that something
  removed the restriction. The random origin of the extension does not matter.

Whether any service actually detects it or treats it as abuse, and what their
terms say, were not investigated. Users' accounts could be affected. Disguising
requests or page checks to avoid detection is not an option for this project,
because it deceives the service about its restriction. If a sub panel embedding
the page is made at all: check the terms first, make it opt-in with the risk
explained, or limit it to services which permit it. (chatgpt.com allows three
extension IDs in its `frame-ancestors`, so allowlisting exists; whose they are is
unverified.)

## 6. Other ways to show the chatbot beside the page

| Way | Removes restrictions | Verdict |
|---|---|---|
| Embedding in the sub panel (section 3) | yes | possible, but see sections 3.4 and 5 |
| 6.1 Hidden page relayed to the sub panel | no | not recommended |
| 6.2 Window overlaid on the sub panel | no | not recommended |
| 6.3 Separate window beside the browser | no | feasible, untested |
| 6.4 Split view | no | feasible, preferred candidate |

### 6.1 Hidden page, operated from the sub panel like VNC (untested)

* An `<iframe>` in the background page is still framing. There is no
  WebExtensions API to create an invisible window. A tab hidden with
  `tabs.hide()` is the realistic place (top level, no header removal).
* `tabs.captureTab()` can take images (requires `<all_urls>`), but smooth
  updates are not expected.
* Operations must be synthesized by content scripts. Such events have
  `isTrusted == false`, which the site can tell. IME, selection, file
  attachment, clipboard and passkeys are not expected to be relayed properly.
* An own chat UI which types into the page and reads replies would be easier to
  use, but depends on each site's DOM, and may conflict with terms against
  automated use more than embedding does (terms not checked).

### 6.2 Window following the position of the sub panel (not prototyped)

Checked against `schemas/windows.json` and `parent/ext-windows.js` of Firefox
`main`.

* `windows.create()` / `windows.update()` can set position and size.
* The panel could probably get its position with `mozInnerScreenX` / `Y`.
* There is no event for moving or resizing a window, so it must be polled.
* `alwaysOnTop` is only a property to be read; it cannot be set. There is no
  parent/child relation of windows either. So the overlaid window goes behind
  when the main window is clicked, and raising it again steals the focus.
  This is the blocker.
* Also expected: lag while dragging, the title bar of the popup, handling of
  minimized/maximized/full screen states and closed sidebars, Wayland (position
  probably ignored), high DPI and multiple monitors.

### 6.3 Separate window, placed once (untested)

Open a narrow window beside the browser once, remember its position and size,
and reuse and raise it for each command. Shrinking the main window to make room
should be optional. This could be a choice "new tab / separate window" in the
options.

### 6.4 Split view

* No WebExtensions API creates or removes a split view (`schemas/tabs.json` of
  Firefox `main`). Extensions can only read `tab.splitViewId` (and
  `tabs.SPLIT_VIEW_ID_NONE`).
* Verified in headless Firefox: with a split view created by the test (with a
  privileged function), `tabs.update()` from an extension page on the other tab
  of the split view loaded the new URL there. The split view was kept, and the
  original tab stayed active. The test used local pages.
* Proposed behavior (not implemented): if the other tab of the context tab's
  split view shows the chosen chatbot, load the prompt URL there; otherwise open
  a new tab as now. Limiting it to chatbot pages avoids overwriting unrelated
  pages. The main change would be in `background/commands.js`.
* Limits: the user must create the split view; it is a pair of tabs, not a
  sidebar kept for every tab; loading starts a new conversation; without split
  view support it falls back to a new tab.
* Unverified: real chatbot pages, operation from TST's sidebar.

## 7. Implementation of the base feature

Structure follows https://github.com/piroor/tst-bookmarks-subpanel (MV2,
MPL 2.0, Makefile, ESLint, CI). Submodules: configs, options and l10n only.

Decisions made while implementing:

* The menu is "Ask <name>" > "Summarize Page", for a single tab. It is disabled
  for pages other than `http:` / `https:`.
* The same items are registered with `menus` (native tab bar, and the native
  menu in TST's sidebar) and with TST's `fake-contextMenu-create`.
* The prompt follows Firefox's `genai-prompts-summarize-page`; the URL has no
  credentials or fragment, and is wrapped in `<pageUrl>`.
* The new tab has the page as its opener, so TST makes it a child.
* No chatbot is chosen by default, to send no URL without the user's choice.
* Presets: Claude, ChatGPT, Copilot, HuggingChat, Mistral Vibe, and a custom
  one. All use `?q=`; no auto-submit. Gemini is not included, because Firefox
  passes the prompt to it with a request header.

Verified: ESLint, jsonlint, and in headless Firefox with TST, with a local
server as a custom chatbot: running from the native tab bar and from TST's
sidebar, the child tab in the tree, disabled and hidden states of the items, and
the options page.

Unverified:

* Whether each real chatbot accepts `?q=`, and whether it submits it.
* Items in TST's emulated context menu.
* Building the XPI with `make` (no `make` / `zip` in the environment) and CI.

## 8. Open questions / next steps

* Check the real chatbots with logged in accounts.
* Decide whether to add split view support (6.4) and/or a separate window (6.3).
* Confirm before submitting to AMO: `data_collection_permissions`
  (`browsingActivity`) in the manifest.
* Decide the name: "TST AI Chat Subpanel" has no sub panel yet.
* Locales other than `en` and `ja`.
* MV2 or MV3 in the future: an earlier note here said blocking `webRequest` is
  practically MV2 only in Firefox. That is probably wrong (Firefox keeps
  `webRequestBlocking` in MV3), but not checked against the documentation.
* Whether TST has an API to open or switch its sub panel (needed only for a sub
  panel).
