/** Small moderation page (spec FR34). Served only after Basic auth; script runs under a nonce CSP. */
export const adminPage = (nonce: string): string => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Dance Arena admin</title>
<style>
body{font:15px/1.4 system-ui,sans-serif;margin:0;padding:16px 20px;background:#14102a;color:#eee}
h1{font-size:20px}h2{font-size:16px;margin-top:28px;color:#ffd84d}
table{border-collapse:collapse;width:100%;max-width:960px}td,th{padding:6px 8px;border-bottom:1px solid #333;text-align:left}
button{font:inherit;padding:4px 10px;margin-right:4px;border-radius:6px;border:0;background:#ff4fa3;color:#fff;cursor:pointer}
button.alt{background:#3a3560}.muted{color:#999}code{font-size:12px}
</style></head><body>
<h1>Dance Arena admin</h1>
<p class="muted">Held runs stay off the boards until approved. Three player reports hide a name automatically.</p>
<h2>Today</h2><div id="stats" class="muted">Loading…</div>
<h2>Held for review</h2><table id="held"></table>
<h2>Reported</h2><table id="reported"></table>
<h2>Recent client errors</h2><table id="errors"></table>
<script nonce="${nonce}">
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when = (ms) => new Date(ms).toLocaleString();
async function act(path) { await fetch(path, { method: 'POST', headers: { 'x-admin-action': '1' } }); load(); }
function rows(list, actions) {
  if (!list.length) return '<tr><td class="muted">Nothing here.</td></tr>';
  return '<tr><th>Name</th><th>Score</th><th>Board</th><th>When</th><th>Reports</th><th></th></tr>' + list.map((s) =>
    '<tr><td>' + esc(s.name) + (s.hidden ? ' <span class="muted">(hidden)</span>' : '') + '<br><code class="muted">' + esc(s.playerId) + '</code></td><td>' + s.score +
    '</td><td>' + esc(s.mode === 'daily' ? 'Daily ' + s.day : 'Week ' + s.week) + '</td><td>' + when(s.createdAt) + '</td><td>' + s.reports + '</td><td>' +
    actions(s) + '</td></tr>').join('');
}
const btn = (label, path, alt) => '<button ' + (alt ? 'class="alt" ' : '') + 'data-p="' + esc(path) + '">' + label + '</button>';
async function load() {
  const r = await fetch('/api/admin/overview');
  const d = await r.json();
  const st = Object.entries(d.stats).map(([k, v]) => esc(k.split(':').slice(1).join(' ')) + ': <b>' + v + '</b>').join(' · ');
  document.getElementById('stats').innerHTML = st || 'No runs yet.';
  document.getElementById('held').innerHTML = rows(d.held, (s) => btn('Approve', '/api/admin/scores/' + s.id + '/approve') + btn('Ban player', '/api/admin/players/' + s.playerId + '/ban', true));
  document.getElementById('reported').innerHTML = rows(d.reported, (s) => (s.hidden ? btn('Show', '/api/admin/scores/' + s.id + '/show') : btn('Hide', '/api/admin/scores/' + s.id + '/hide')) + btn('Ban player', '/api/admin/players/' + s.playerId + '/ban', true));
  document.getElementById('errors').innerHTML = d.errors.length ? d.errors.map((e) => '<tr><td>' + when(e.at) + '</td><td>' + esc(e.message) + '</td><td class="muted">' + esc(e.url) + '</td></tr>').join('') : '<tr><td class="muted">No errors.</td></tr>';
}
document.addEventListener('click', (e) => { const p = e.target.closest('button[data-p]'); if (p) act(p.dataset.p); });
load();
</script></body></html>`;
