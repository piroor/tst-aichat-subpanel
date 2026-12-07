const params = new URLSearchParams(location.search);
document.getElementById('panel').src = `panel.html?${params}`;

// the driver reads this after a while
setTimeout(async () => {
  const background = await browser.runtime.getBackgroundPage();
  document.getElementById('result').textContent = JSON.stringify(background.records);
}, 15000);
