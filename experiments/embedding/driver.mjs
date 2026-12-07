// Usage: node driver.mjs <path to tests/lib/firefox.js> <addon directory> <strip: 0|1>
// Launches Firefox with a temporary profile, installs the test addon, opens the
// host page, and prints how each embedded page was loaded.
import { pathToFileURL } from 'url';

const [libPath, addonDirectory, strip] = process.argv.slice(2);
const { launchFirefox, createWorkDirectory, removeWorkDirectory, wait } = await import(pathToFileURL(libPath));

const workDirectory = createWorkDirectory();
const device = await launchFirefox({ name: 'embed', workDirectory });
try {
  await device.installAddon(addonDirectory);
  await wait(3000);
  await device.call('WebDriver:ExecuteAsyncScript', {
    script: `const [strip, done] = arguments;
      const policy = WebExtensionPolicy.getByID('embed-test@example.invalid');
      const win = Services.wm.getMostRecentWindow('navigator:browser');
      win.gBrowser.selectedTab = win.gBrowser.addTab('moz-extension://' + policy.mozExtensionHostname + '/host.html?strip=' + strip, {
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      });
      done(null);`,
    args: [Number(strip)],
  });
  await wait(20000);

  // documents actually loaded in frames, under the host page
  const { value: frames } = await device.call('WebDriver:ExecuteScript', {
    script: `const win = Services.wm.getMostRecentWindow('navigator:browser');
      const tab = Array.from(win.gBrowser.tabs).find(tab => tab.linkedBrowser.currentURI.spec.includes('host.html'));
      const walk = (context, depth) => context.children.flatMap(child => [
        { depth, uri: child.currentWindowGlobal?.documentURI?.spec },
        ...walk(child, depth + 1),
      ]);
      return walk(tab.linkedBrowser.browsingContext, 1);`,
  });
  console.log('--- frames (depth 1: panel, depth 2: embedded pages)');
  for (const frame of frames)
    console.log(`${'  '.repeat(frame.depth - 1)}${frame.uri.slice(0, 110)}`);

  const result = await device.runInPage('host.html', win => win.document.getElementById('result').textContent);
  console.log('--- responses');
  for (const record of JSON.parse(result || '[]'))
    console.log(`${record.status} ${record.url.slice(0, 60).padEnd(60)} xfo=${JSON.stringify(record.xfo)} frame-ancestors=${JSON.stringify(record.csp)}`);
}
finally {
  await device.quit();
  await removeWorkDirectory(workDirectory);
}
