# Embedding experiment

Checks whether pages of AI chatbots can be embedded in a page of an extension
(the way of a TST sub panel). See `docs/research.md` for results.

    node driver.mjs <path to treestyletab/tests/lib/firefox.js> <path to addon> <strip: 0|1>
    node driver-cookie.mjs <path to treestyletab/tests/lib/firefox.js> <path to addon>

* `strip=0`: just embeds pages. `strip=1`: removes headers refusing embedding.
* The drivers launch a temporary headless Firefox with the launcher of the tests
  of Tree Style Tab (Marionette), and need Node.js.
