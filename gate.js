// The login screen and the band members list.
{
  const $ = i => document.getElementById(i), show = (i, on) => { $(i).hidden = !on; };
  const B = window.Band; let started = false, me = null, making = false, stopList = null, people = [];
  const WHY = {
    'auth/invalid-credential': 'That email or password is wrong.', 'auth/wrong-password': 'That email or password is wrong.', 'auth/user-not-found': 'That email or password is wrong.',
    'auth/invalid-email': 'Check the email address.', 'auth/missing-password': 'Type your password.', 'auth/missing-email': 'Type your email address first.', 'auth/weak-password': 'Use a password of at least 6 characters.',
    'auth/email-already-in-use': 'There is already an account for that email. Sign in, or use Google if you did last time.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, or use an email and password.', 'auth/network-request-failed': 'No internet connection. Connect, then try again.',
    'auth/unauthorized-domain': 'This web address isn\'t approved yet. Add it in Firebase under Authentication, Settings, Authorized domains.', 'auth/operation-not-allowed': 'This way of signing in isn\'t turned on yet in Firebase.',
  };
  const note = (t, good) => { $('gmsg').textContent = t || ''; $('gmsg').className = good ? 'good' : ''; show('gmsg', !!t); };
  const run = async (f, done) => { note(''); try { await f(); done && done(); } catch (e) { if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return; note(WHY[e.code] || 'That didn\'t work. Check the internet connection and try again.'); } };
  const mode = m => { making = m; $('gsub').textContent = m ? 'Create account' : 'Sign in'; $('gswap').textContent = m ? 'I already have an account' : 'Create an account'; $('gp').autocomplete = m ? 'new-password' : 'current-password'; show('gforgot', !m); note(''); };
  const view = (v, h, t) => { for (const x of ['gin', 'gver', 'gstr']) show(x, x === v); $('gh').textContent = h; $('gt').textContent = t; };

  if (!B) view('', 'Almost ready', 'This site still needs its Firebase settings in config.js.');
  else {
    B.onUser(u => {
      me = u; note('');
      if (u.state === 'in') {
        show('gate', false); show('app', true); $('who').textContent = u.name; manage(u.role);
        window.setRole(u.role !== 'view', u.name);
        if (!started) { started = true; window.startSongs(); }
        return;
      }
      if (started) { location.reload(); return; }     // signed out or removed while the page was open
      show('gate', true); show('app', false);
      if (u.state === 'out') view('gin', 'Song finder', 'Sign in to see your band\'s songs.');
      if (u.state === 'verify') view('gver', 'Check your email', 'We sent a link to ' + u.email + '. Open it, then come back here. It may be in your spam folder.');
      if (u.state === 'stranger') view('gstr', 'You\'re not on the list yet', 'Ask your band leader to add ' + u.email + '. This page opens by itself once they do.');
      if (u.state === 'wait') view('gstr', 'Connecting', 'Opening your band\'s songs. If this takes long, check the internet connection.');
    });
    $('ggoogle').onclick = () => run(B.google);
    $('gform').onsubmit = e => { e.preventDefault(); run(() => (making ? B.signup : B.login)($('ge').value.trim(), $('gp').value)); };
    $('gswap').onclick = () => mode(!making);
    $('gforgot').onclick = () => run(() => B.reset($('ge').value.trim()), () => note('If that email has an account, a link to set a new password is on its way.', true));
    $('gdone').onclick = () => run(B.recheck, () => { if (me.state === 'verify') note('That email isn\'t confirmed yet. Open the link in it first.'); });
    $('gresend').onclick = () => run(B.resend, () => note('Sent again.', true));
    for (const i of ['gout1', 'gout2', 'out']) $(i).onclick = () => B.out();

    /* band members: the owner and co-owners. Only the owner can make or remove a co-owner. */
    const ROLE = { owner: 'Owner', coowner: 'Co-owner', edit: 'Can edit', view: 'Can view' }, RANK = ['owner', 'coowner', 'edit', 'view'];
    const mayGive = () => me.role === 'owner' ? ['view', 'edit', 'coowner'] : ['view', 'edit'];
    const options = (s, v) => { s.replaceChildren(...mayGive().map(r => { const o = document.createElement('option'); o.value = r; o.textContent = ROLE[r]; return o; })); s.value = v; };
    function manage(role) {
      const can = role === 'owner' || role === 'coowner'; show('members', can);
      if (!can) { stopList && stopList(); stopList = null; $('mdlg').open && $('mdlg').close(); return; }
      options($('mr'), 'view'); $('mwhat').textContent = role === 'owner' ? 'A co-owner can edit songs and add or remove band members. Only you can make or remove a co-owner.' : 'You can add and remove band members. Only the owner can make or remove a co-owner.';
      if (people.length) list(people);
    }
    const fail = e => { $('mmsg').textContent = e && e.code === 'invalid_argument' ? 'You don\'t have permission to make that change.' : 'That didn\'t save. Check the internet connection and try again.'; show('mmsg', true); };
    function list(a) {
      people = a; a.sort((x, y) => RANK.indexOf(x.role) - RANK.indexOf(y.role) || x.email.localeCompare(y.email));
      $('mlist').replaceChildren(...a.map(m => {
        const li = document.createElement('li'), b = document.createElement('b'); b.textContent = m.email; li.append(b);
        if (!mayGive().includes(m.role)) { const s = document.createElement('span'); s.textContent = ROLE[m.role] || m.role; li.append(s); return li; }
        const s = document.createElement('select'); s.setAttribute('aria-label', 'Access for ' + m.email);
        options(s, m.role); s.onchange = () => B.setMember(m.email, s.value).catch(e => { fail(e); list(people); });
        const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Remove';
        x.onclick = () => { if (x.dataset.sure) B.dropMember(m.email).catch(fail); else { x.dataset.sure = 1; x.textContent = 'Tap again to remove'; setTimeout(() => { delete x.dataset.sure; x.textContent = 'Remove'; }, 4000); } };
        li.append(s, x); return li;
      }));
    }
    $('members').onclick = () => { show('mmsg', false); $('mlink').textContent = location.origin + location.pathname; $('mdlg').showModal(); stopList = stopList || B.members(list, fail); };
    $('mform').onsubmit = async e => {
      e.preventDefault(); show('mmsg', false); const m = $('me').value.trim().toLowerCase();
      if (!/^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(m)) { $('mmsg').textContent = 'Check the email address.'; return show('mmsg', true); }
      if (m === me.email) { $('mmsg').textContent = 'That\'s you. You already have full access.'; return show('mmsg', true); }
      try { await B.setMember(m, $('mr').value); $('me').value = ''; } catch (x) { fail(x); }
    };
    $('mcopy').onclick = async () => { try { await navigator.clipboard.writeText('Our band\'s songs are here: ' + $('mlink').textContent + '\nSign in with the email address I added for you.'); $('mcopy').textContent = 'Copied'; setTimeout(() => $('mcopy').textContent = 'Copy an invite message', 2000); } catch {} };
    $('mclose').onclick = () => $('mdlg').close();
  }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
