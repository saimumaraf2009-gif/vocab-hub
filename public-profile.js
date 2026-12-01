/* VocabHub public profile sync.
   Publishes ONLY: display name, institution, class and profile photo (resized to 256px JPEG).
   Bio, location, goal, favourite category and all learning data stay private on this device.
   Requires supabase-public-profile.sql to be run once in Supabase. */
(function () {
  'use strict';
  let lastSig = '', busy = false;

  const auth = () => window.VocabAuth || null;
  const photoSig = p => p ? p.length + ':' + p.slice(-40) : '';

  function resize(dataUrl) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const S = 256, c = document.createElement('canvas');
        c.width = c.height = S;
        const m = Math.min(img.width, img.height), sx = (img.width - m) / 2, sy = (img.height - m) / 2;
        const g = c.getContext('2d');
        g.fillStyle = '#111'; g.fillRect(0, 0, S, S);
        g.drawImage(img, sx, sy, m, m, 0, 0, S, S);
        c.toBlob(b => b ? res(b) : rej(new Error('Image conversion failed')), 'image/jpeg', 0.85);
      };
      img.onerror = () => rej(new Error('Could not read the photo'));
      img.src = dataUrl;
    });
  }

  function signature(user) {
    return [user.id, D.name || '', D.institution || '', D.klass || '', photoSig(D.profilePhoto)].join('|');
  }

  async function sync(force) {
    const A = auth(), client = A && A.getClient && A.getClient(), user = A && A.getUser && A.getUser();
    if (!client || !user || busy) return;
    const sig = signature(user);
    if (!force && sig === lastSig) return;
    busy = true;
    try {
      let url = null;
      const path = user.id + '/avatar.jpg';
      if (D.profilePhoto) {
        const ps = photoSig(D.profilePhoto);
        if (!D.pubAvatar || D.pubAvatar.sig !== ps || D.pubAvatar.uid !== user.id) {
          const blob = await resize(D.profilePhoto);
          const up = await client.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
          if (up.error) throw up.error;
          const pub = client.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
          D.pubAvatar = { sig: ps, uid: user.id, url: pub };
          save();
        }
        url = D.pubAvatar.url;
      } else if (D.pubAvatar) {
        try { await client.storage.from('avatars').remove([path]); } catch (e) {}
        delete D.pubAvatar; save();
      }
      const r = await client.rpc('update_public_profile', {
        p_name: D.name && D.name !== 'Learner' ? D.name : '',
        p_institution: D.institution || '',
        p_class: D.klass || '',
        p_avatar: url || ''
      });
      if (r.error) throw r.error;
      lastSig = sig;
    } catch (e) {
      console.warn('VocabHub public profile sync failed:', e);
    } finally { busy = false; }
  }

  window.pubSync = sync;
  setInterval(() => sync(false), 4000);
  setTimeout(() => sync(false), 2500);
})();
