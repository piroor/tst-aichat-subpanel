// pages to be embedded: AI chatbots, and controls which allow or refuse embedding
const TARGETS = [
  'https://chatgpt.com/',
  'https://claude.ai/',
  'https://gemini.google.com/',
  'https://huggingface.co/chat/',
  'https://chat.mistral.ai/chat',
  'https://copilot.microsoft.com/',
  'https://example.com/',  // control: allows embedding
  'https://github.com/',   // control: refuses embedding
];

// a page to be embedded can be specified with "target"
const target = new URLSearchParams(location.search).get('target');
for (const url of target ? [target] : TARGETS) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'width:280px;height:160px';
  frame.src = url;
  document.getElementById('frames').appendChild(frame);
}
