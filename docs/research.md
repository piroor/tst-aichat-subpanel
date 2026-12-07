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
A chat of the addon's own in the sub panel, calling APIs, is prototyped (section
10).
**Embedding with rewritten headers (sections 3 and 4) conflicts with Mozilla's
add-on policy and is not recommended; see section 9.**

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

> Superseded by section 9: following the points below does not make it
> acceptable. Removing only `frame-ancestors`, or making it opt-in, still relaxes
> the CSP, which Mozilla's add-on policy forbids.

* Removing the whole `Content-Security-Policy` header also drops the site's other
  protections (XSS etc.). Remove only the `frame-ancestors` directive (and
  `X-Frame-Options`), only for sub frames of this extension's panel page.
* It requires a very strong permission (`<all_urls>` + blocking
  `webRequest`) and works against the sites' intent; consider making it opt-in
  (optional permission requested from the options page) and explaining it.
* Sites may change their headers / bot checks at any time.

## 4. Proposed design

> Item 2 (the optional sub panel) is not recommended any more; see section 9.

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

Whether any service actually detects it or treats it as abuse was not
investigated. Their terms are summarized in section 9. Users' accounts could be affected. Disguising
requests or page checks to avoid detection is not an option for this project,
because it deceives the service about its restriction. If a sub panel embedding
the page is considered at all, it needs permission of the service, and also
confirmation that Mozilla's add-on policy allows it (section 9). (chatgpt.com allows three
extension IDs in its `frame-ancestors`, so allowlisting exists; whose they are is
unverified.)

## 6. Other ways to show the chatbot beside the page

| Way | Removes restrictions | Verdict |
|---|---|---|
| Embedding in the sub panel (section 3) | yes | technically possible, not recommended (section 9) |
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
  use, but depends on each site's DOM, and conflicts with terms against
  automated use more directly than embedding does (section 11).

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

## 9. Add-on policy and terms of service about embedding

Checked on 2026-12-07, for embedding the chatbot pages in a sub panel by
removing the headers which refuse framing. The pages were fetched and quoted by
helper agents; the full texts were not read again. The risk levels are an
interpretation, not legal advice.

### 9.1 Mozilla Add-on Policies (decisive)

https://extensionworkshop.com/documentation/publish/add-on-policies/ (last
update 2026-12-01), "Development Practices":

> Add-ons must not relax web page security headers, such as the Content Security
> Policy.

* It applies to both listed and self-distributed add-ons. Non-compliant add-ons
  may be rejected or blocked.
* Removing only `frame-ancestors` is also read as relaxing the CSP, and making
  the feature opt-in does not help.
* `X-Frame-Options` is not named.

### 9.2 Terms of the services

None of the texts read names iframes or rewriting headers. The relevant clauses
forbid circumventing protective measures or restrictions. The headers refusing
framing protect against clickjacking, so removing them reads naturally as such
circumvention, even with manual input only and no scraping.

| Service | Risk | Clause | Source (effective date) |
|---|---|---|---|
| Claude | high | "bypassing any of our systems or protective measures" (section 3); the Usage Policy also forbids bypassing restrictions | https://www.anthropic.com/legal/consumer-terms (2025-10-08), https://www.anthropic.com/legal/aup (2026-11-12) |
| ChatGPT | high | "bypass any protective measures or safety mitigations we put on our Services" | https://openai.com/policies/row-terms-of-use/ (2026-01-01) |
| Gemini | high | "bypassing our systems or protective measures" | https://policies.google.com/terms (2026-07-30) |
| Mistral | high | "circumventing, or bypassing security or moderation mechanisms" (section 3(e)) | https://legal.mistral.ai/terms/row-consumer-terms (2026-10-12) |
| Copilot | medium to high | "Don't circumvent any restrictions on access to, usage, or availability of the Services" (3.a.vi) | https://www.microsoft.com/en-us/servicesagreement (2026-09-30) |
| HuggingChat | medium, uncertain | "bypass restrictions" in the Content Policy, with tunnels and proxies as examples; may not cover this case | https://huggingface.co/content-policy (2025-04-10) |

Who may be affected:

* Users: the services provide for suspending accounts on violations. For Google
  and Microsoft, other services of the account may be affected too.
* Developers: Google's terms also forbid "providing services that encourage
  others to violate these terms".

### 9.3 Limits of this check

* Terms specific to HuggingChat require login and were not read.
* Only the non-EEA version of Mistral's consumer terms was read.
* Differences of Japanese or Japan specific versions were not checked.
* Actual enforcement and cases of suspension were not investigated.
* Google's Generative AI Prohibited Use Policy is announced to be updated on
  2027-01-05.

### 9.4 Consequences

* Do not implement embedding with rewritten headers. For showing a chatbot
  beside the page, split view (6.4) rewrites nothing and is the candidate.
* The implemented feature (a new tab with `?q=`) removes no restriction. Note
  that Copilot's terms say "Don't use tools or computer programs (like bots or
  scrapers) to access Copilot"; opening a link by the user's operation is
  unlikely to be meant, but check whether `?q=` submits the prompt
  automatically (https://www.microsoft.com/en-us/microsoft-copilot/for-individuals/termsofuse,
  2026-08-18).

## 10. Own chat UI in the sub panel, calling APIs

An alternative to embedding: the sub panel shows the addon's own chat page, and
the background page calls APIs of the services. No page of a service is embedded
and no header is rewritten, so the problems of section 9 do not arise.

### 10.1 Design

* The sub panel talks to the background page with `runtime.connect()` (a sub
  panel cannot receive `runtime.sendMessage()` of the background page). TST adds
  `?windowId=` to the URL of the panel.
* Only host permissions of the APIs are needed to call them.
* The user needs an API key, billed separately. Subscriptions of the web services
  cannot be used.
* Rough cost of one summary (10k input and 1k output tokens, prices cached on
  2026-11-03): Claude Haiku 5.5 about $0.0015, Sonnet 5.5 about $0.03, Opus 5.5
  about $0.06.
* APIs seen as available: Claude, OpenAI, Gemini, Mistral, Hugging Face, and
  local LLM servers with an OpenAI compatible API. No public API seems to exist
  for the consumer Copilot. Except for Claude, this is from knowledge, not
  checked.
* A URL alone is not enough for most APIs. Claude has the server side web fetch
  tool (no extra charge besides tokens, cannot read pages requiring login, URLs
  up to 250 characters). Otherwise the addon would have to extract the text of
  the page, which needs permissions to read pages.
* Keys are stored in `storage.local`, not synchronized. Replies are untrusted
  input (prompt injection by pages). Anthropic's documentation of web fetch warns
  of data exfiltration when untrusted input and sensitive data are mixed.
* Not checked: how terms of each API treat clients using the user's own key.
* TST has no API for other addons to open or switch the sub panel
  (`kCOMMAND_SWITCH_SUBPANEL` is internal; TST 4.5.0).

### 10.2 Prototype

* Backends: Claude (official SDK, bundled with esbuild into `extlib/`, with web
  fetch and server side fallback on refusals) and OpenAI compatible APIs
  (`fetch`, chat only).
* "Summarize Page (Sub Panel)" is available only with Claude, because the others
  cannot read the URL.
* Replies are rendered as Markdown (parsed by `marked`). Elements are built from
  the tokens one by one, without HTML strings: HTML in replies is shown as text,
  images are not loaded (shown as links), and only `http:` / `https:` links are
  opened, in tabs by the background page.
* Conversations are kept only in memory, one per window.
* Not done: extracting page text, saving history, other native APIs.

### 10.3 Verification of the prototype

Verified in headless Firefox with TST, with real clicks and key input, against a
local server imitating both APIs (the test pointed the SDK at it): the sub panel
is registered and shown, streaming, continuation after `pause_turn`, history of
the second turn, stopping (the stopped turn is not kept in the history),
"Summarize Page (Sub Panel)", an authentication error, chat via an OpenAI
compatible API, and HTML in replies shown as text.

Note: with the API version `2026-10-21`, the SDK sends the key as
`Authorization: Bearer`, not `X-Api-Key`.

Verified by the maintainer with the real Claude API (2026-12-07):

* Summarizing a page into the sub panel.
* Further questions after the summary, so the previous reply is accepted when it
  is sent back.
* Input with IME: committing conversions in small pieces did not send the text.
* A page requiring Basic authentication could not be summarized (the reply said
  so). This is expected: web fetch runs on Anthropic's servers without the
  credentials of the browser. Pages requiring login or in private networks should
  be the same (not tried). Supporting them needs the addon to extract the text
  of the page and send it, which should be an explicit choice of the user.

Unverified:

* Real APIs: refusals and fallback, actual cost, long URLs (over 250
  characters), OpenAI compatible APIs.
* Requesting the permission for an OpenAI compatible server by the button, and
  real local LLM servers (they may need to allow the origin of the extension).
* Building the XPI with `make`. For AMO, the bundled SDK will need the source and
  build instructions to be submitted.

## 11. Terms about mirroring a chatbot tab into the sub panel

The idea: keep the chatbot open in a background tab, watch its content, and show
it in the addon's own chat screen in the sub panel.

Checked on 2026-12-07. The clauses were fetched and quoted by a helper agent; the
full texts were not read again. The judgments are an interpretation, not legal
advice.

**Conclusion: do not implement it.** With most of the services it is likely to
violate the terms, even if it only reads replies and sends no input.

| Service | Judgment | Clauses | Source (effective date) |
|---|---|---|---|
| Claude (claude.ai) | likely violation | "To crawl, scrape, or otherwise harvest data or information from our Services" / "to access the Services through automated or non-human means" (except via an API key or where explicitly permitted) (section 3) | https://www.anthropic.com/legal/consumer-terms (2025-10-08) |
| ChatGPT | likely violation | "Automatically or programmatically extract data or Output" | https://openai.com/policies/row-terms-of-use/ (2026-01-01) |
| Copilot | likely violation | "Don't use tools or computer programs (like bots or scrapers) to access Copilot." | https://www.microsoft.com/en-us/microsoft-copilot/for-individuals/termsofuse (2026-08-18) |
| Mistral | likely violation | "Use any method to extract any content from the Mistral AI Products other than as permitted through the Mistral AI Products" (section 3(f)) | https://legal.mistral.ai/terms/row-consumer-terms (2026-10-12) |
| Gemini | depends on interpretation | the forbidden automated access is one violating machine-readable instructions like robots.txt; scraping content of others is listed as a ground of suspension | https://policies.google.com/terms (2026-07-30, Japan version) |
| HuggingChat | unknown | no clear clause in the texts read | https://huggingface.co/terms-of-service (2022-09-15), https://huggingface.co/content-policy (2025-04-10) |

* No exception for the user's own conversations was found: the clauses restrict
  the way to take contents out.
* There is room to argue that it only shows again, in the user's own browser, a
  page the user opened. But watching continuously and importing automatically
  fits the wording well.
* Sending input from the sub panel too would be operating the service by a
  program, which is clearer.
* Unlike embedding (section 9), no header is rewritten, so the Mozilla policy
  about security headers is not involved. Against the terms of the services it is
  more direct.
* The users' accounts would be at risk.
* Alternatives: the chat via APIs (section 10), or split view (6.4), which reads
  nothing from the pages.

Not checked: Anthropic's Usage Policy about this point, the Microsoft Services
Agreement about this point, supplemental terms of Hugging Face (and HuggingChat),
the EEA version of Mistral's terms, and actual enforcement.
