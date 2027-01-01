// Release notes after an update, and the one-click update button.
window.tsukineUpdate = version => {
  document.getElementById('upd')?.remove();
  const button = el('button', { id: 'upd', className: 'bt', textContent: version === 'failed' ? 'Update failed. Try again' : `Update to ${version}` });
  button.onclick = () => {
    window.updateRequest = Date.now();
    button.textContent = 'Downloading… Tsukine will restart';
    button.disabled = true;
  };
};
fetch('/CHANGELOG.md').then(r => r.text()).then(text => {
  const [version, ...notes] = (text.split(/^## /m)[1] || '').trim().split('\n');
  try {
    if (!version || localStorage.getItem('tsukine-version') === version.trim()) return;
    localStorage.setItem('tsukine-version', version.trim());
  } catch { return; }
  const box = el('div', { id: 'whatsnew' });
  el('h2', { textContent: `What’s new in ${version.trim()}` }, box);
  el('p', { textContent: notes.join('\n').trim() }, box);
  el('button', { className: 'bt', textContent: 'Close', onclick: () => box.remove() }, box);
});
