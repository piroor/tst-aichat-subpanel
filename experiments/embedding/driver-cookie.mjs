// Usage: node driver-cookie.mjs <path to tests/lib/firefox.js> <addon directory>
// Sets a cookie by visiting a site as a top level page, and checks whether the
// same site embedded in a page of the extension can see it.
import { pathToFileURL } from 'url';

const [libPath, addonDirectory] = process.argv.slice(2);
const { launchFirefox, createWorkDirectory, removeWorkDirectory, wait } = await import(pathToFileURL(libPath));

const workDirectory = createWorkDirectory();
const device = await launchFirefox({ name: 'cookie', workDirectory });
const open = url => device.call('WebDriver:ExecuteAsyncScript', {
  script: `const [url, done] = arguments;
    const win = Services.wm.getMostRecentWindow('navigator:browser');
    win.gBrowser.selectedTab = win.gBrowser.addTab(url, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
    done(null);`,
  args: [url],
});
try {
  await device.installAddon(addonDirectory);
  await wait(3000);
  await open('https://httpbin.org/cookies/set?first_party_cookie=1');
  await wait(8000);
  const { value: host } = await device.call('WebDriver:ExecuteScript', {
    script: `return WebExtensionPolicy.getByID('embed-test@example.invalid').mozExtensionHostname;`,
  });
  await open(`moz-extension://${host}/host.html?strip=0&target=${encodeURIComponent('https://httpbin.org/cookies')}`);
  await wait(10000);

  await device.call('Marionette:SetContext', { value: 'content' });
  for (const handle of await device.call('WebDriver:GetWindowHandles')) {
    await device.call('WebDriver:SwitchToWindow', { handle, focus: false });
    const { value: url } = await device.call('WebDriver:GetCurrentURL');
    if (!url.includes('host.html'))
      continue;
    await device.call('WebDriver:SwitchToFrame', { id: 0 }); // panel
    await device.call('WebDriver:SwitchToFrame', { id: 0 }); // embedded page
    const { value } = await device.call('WebDriver:ExecuteScript', { script: 'return location.href + " => " + document.body.textContent.trim();' });
    console.log('embedded:', value);
  }
  await device.call('Marionette:SetContext', { value: 'chrome' });
  const { value: cookies } = await device.call('WebDriver:ExecuteScript', {
    script: `return Services.cookies.cookies.filter(cookie => cookie.host.includes('httpbin')).map(cookie => cookie.name + ' partition=' + (cookie.originAttributes.partitionKey || '(none)'));`,
  });
  console.log('cookies:', cookies);
}
finally {
  await device.quit();
  await removeWorkDirectory(workDirectory);
}
