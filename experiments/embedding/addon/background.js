// Records response headers of embedded pages, and removes headers refusing
// embedding for pages opened with "strip=1".
window.records = [];

const REFUSING = ['x-frame-options', 'content-security-policy', 'content-security-policy-report-only'];

browser.webRequest.onHeadersReceived.addListener(details => {
  const strip = /[?&]strip=1/.test(details.documentUrl || '');
  const headers = details.responseHeaders || [];
  window.records.push({
    url:    details.url,
    status: details.statusCode,
    strip,
    xfo:    headers.filter(header => header.name.toLowerCase() == 'x-frame-options').map(header => header.value),
    csp:    headers
      .filter(header => header.name.toLowerCase() == 'content-security-policy')
      .map(header => (header.value.match(/frame-ancestors[^;]*/) || [''])[0])
      .filter(value => !!value),
  });
  if (!strip)
    return {};
  return {
    responseHeaders: headers.filter(header => !REFUSING.includes(header.name.toLowerCase())),
  };
}, { urls: ['<all_urls>'], types: ['sub_frame'] }, ['blocking', 'responseHeaders']);
