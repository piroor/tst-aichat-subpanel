# TST AI Chat Subpanel

![Build Status](https://github.com/piroor/tst-aichat-subpanel/actions/workflows/main.yml/badge.svg?branch=main)

A Firefox addon providing the "Ask AI chatbot" command of Firefox's tab context menu for [Tree Style Tab](https://addons.mozilla.org/firefox/addon/tree-style-tab/) users.
It opens the chosen chatbot in a new tab with a prompt to summarize the page. It also works on the native tab bar.

It also provides an experimental chat in a subpanel of Tree Style Tab. The subpanel does not embed web pages of chatbots: it is a chat screen of this addon which calls the [Claude API](https://platform.claude.com/) or an OpenAI compatible API with your own API key.

Choose your chatbot on the options page before using it. You can also choose which "Summarize Page" items appear in the context menu: one to open in a child tab, one to show in the subpanel, or both.

* [Development builds for each commit are available at "Artifacts" of the CI/CD action](https://github.com/piroor/tst-aichat-subpanel/actions?query=workflow%3ACI%2FCD)

## Known restrictions

* The chatbot chosen in Firefox's settings is not detected, so you need to choose it again on the options page. This is due to a restriction of WebExtensions API.
* Google Gemini is not supported. Firefox passes the prompt to it with a special request header, and it requires stronger permissions for addons to do the same.
* The prompt is passed via a query parameter of the URL. The addon does not type or submit it into the page, so you may need to submit it by yourself.
* Only pages with `http:` or `https:` URL can be summarized, and only one tab at a time. The chatbot receives just the URL, so it cannot read pages which require login.

* About the chat in the subpanel:
  * Tree Style Tab is required.
  * You need your own API key. For the Claude API, issue it at [Claude Platform](https://platform.claude.com/). An OpenAI compatible API needs its base URL and a model name, and a key if the server requires it (local servers may not). For such a server, you also need to allow access to it with the button on the options page.
  * Usage of the APIs is billed by the services, separately from their subscription plans. A subscription of a chatbot (like Claude Pro or ChatGPT Plus) cannot be used for the subpanel.
  * It is not the web page of the chatbot: conversations are not shared with the history on the chatbot's website, and features of the website are not available.
  * The subpanel does not read or mirror chatbot pages opened in tabs, because it is likely to violate terms of the services.
  * "Summarize Page" for the subpanel is available only with the Claude API, which reads the page from its URL. Pages requiring login cannot be read.
  * The subpanel is not opened automatically. Show it in Tree Style Tab by yourself. Note that "Summarize Page" for the subpanel calls the API, and is billed, even while the subpanel is not shown.
  * Images in replies are not loaded, they are shown as links.
  * Each window has one conversation. It is lost when the window is closed or Firefox is restarted, and a new one starts when you summarize a page or send a message after changing the API or the model.
  * API keys are stored without encryption in your Firefox profile.

## Privacy Policy

This software does not collect any privacy data automatically.
When you run a command of this software, the URL of the page (without credentials and the fragment) and the prompt are sent to the chatbot service you chose, and its privacy policy applies to them.
When you use the chat in the subpanel, your messages, the conversation and your API key are sent to the API you chose.

This includes ability to synchronize options across multiple devices automatically via Firefox Sync.
Any data you input to options may be sent to Mozilla's Sync server, if you configure Firefox to activate Firefox Sync.

このソフトウェアはいかなるプライバシー情報も自動的に収集しません。
このソフトウェアのコマンドを実行すると、ページのURL（認証情報とフラグメントを除く）とプロンプトが、あなたが選択したチャットボットのサービスに送信され、そのサービスのプライバシーポリシーが適用されます。
サブパネルのチャットを使うと、入力した内容と会話の履歴、APIキーが、あなたが選択したAPIに送信されます。

このソフトウェアはFirefox Syncを介して自動的に設定情報をデバイス間で同期する機能を含みます。
Firefox Syncを有効化している場合、設定画面に入力されたデータは、Mozillaが運用するSyncサーバーに送信される場合があります。
