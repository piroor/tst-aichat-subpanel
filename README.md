# TST AI Chat Subpanel

![Build Status](https://github.com/piroor/tst-aichat-subpanel/actions/workflows/main.yml/badge.svg?branch=main)

A Firefox addon providing the "Ask AI chatbot" command of Firefox's tab context menu for [Tree Style Tab](https://addons.mozilla.org/firefox/addon/tree-style-tab/) users.
It opens the chosen chatbot in a new tab with a prompt to summarize the page. It also works on the native tab bar.
Showing the chatbot in a subpanel of Tree Style Tab is not implemented yet.

Choose your chatbot on the options page before using it.

* [Development builds for each commit are available at "Artifacts" of the CI/CD action](https://github.com/piroor/tst-aichat-subpanel/actions?query=workflow%3ACI%2FCD)

## Known restrictions

* The chatbot chosen in Firefox's settings is not detected, so you need to choose it again on the options page. This is due to a restriction of WebExtensions API.
* Google Gemini is not supported. Firefox passes the prompt to it with a special request header, and it requires stronger permissions for addons to do the same.
* The prompt is passed via a query parameter of the URL. The addon does not type or submit it into the page, so you may need to submit it by yourself.
* Only pages with `http:` or `https:` URL can be summarized, and only one tab at a time. The chatbot receives just the URL, so it cannot read pages which require login.

## Privacy Policy

This software does not collect any privacy data automatically.
When you run a command of this software, the URL of the page (without credentials and the fragment) and the prompt are sent to the chatbot service you chose, and its privacy policy applies to them.

This includes ability to synchronize options across multiple devices automatically via Firefox Sync.
Any data you input to options may be sent to Mozilla's Sync server, if you configure Firefox to activate Firefox Sync.

このソフトウェアはいかなるプライバシー情報も自動的に収集しません。
このソフトウェアのコマンドを実行すると、ページのURL（認証情報とフラグメントを除く）とプロンプトが、あなたが選択したチャットボットのサービスに送信され、そのサービスのプライバシーポリシーが適用されます。

このソフトウェアはFirefox Syncを介して自動的に設定情報をデバイス間で同期する機能を含みます。
Firefox Syncを有効化している場合、設定画面に入力されたデータは、Mozillaが運用するSyncサーバーに送信される場合があります。
