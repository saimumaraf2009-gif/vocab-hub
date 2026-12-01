/* VocabHub public profile sync.
   Public fields: display name, institution, class and avatar. Private fields and learning data
   live in user_app_data, protected by RLS. Profile photo files are stored in each user's folder. */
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
    return [user.id, D.name || '', D.institution || '', D.klass || '', D.location || '', photoSig(D.profilePhoto)].join('|');
  }

  async function sync(force) {
    const A = auth(), client = A && A.getClient && A.getClient(), user = A && A.getUser && A.getUser();
    if (!client || !user || busy || !window.VocabCloud || !window.VocabCloud.isReady()) return;
    const sig = signature(user);
    if (!force && sig === lastSig) return;
    busy = true;
    try {
      let url = null;
      const path = user.id + '/avatar.jpg';
      if (D.profilePhoto && /^data:image\//i.test(D.profilePhoto)) {
        const sourceSig = photoSig(D.profilePhoto);
        const blob = await resize(D.profilePhoto);
        const up = await client.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
        if (up.error) throw up.error;
        url = client.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
        D.profilePhoto = url;
        D.pubAvatar = { sig: photoSig(url), sourceSig, uid: user.id, url };
        if (typeof save === 'function') save();
      } else if (D.profilePhoto && /^https:\/\//i.test(D.profilePhoto)) {
        url = D.profilePhoto;
      } else if (D.pubAvatar && D.pubAvatar.uid === user.id) {
        try { await client.storage.from('avatars').remove([path]); } catch (e) {}
        delete D.pubAvatar;
        D.profilePhoto = '';
        if (typeof save === 'function') save();
      }

      const r = await client.rpc('update_public_profile', {
        p_name: D.name && D.name !== 'Learner' ? D.name : '',
        p_institution: D.institution || '',
        p_class: D.klass || '',
        p_avatar: url || ''
      });
      if (r.error) throw r.error;
      const desiredName = String(D.name || '').trim().slice(0, 70);
      const currentName = String((user.user_metadata && user.user_metadata.display_name) || '').trim();
      if (desiredName && desiredName !== 'Learner' && desiredName !== currentName) {
        const metaUpdate = await client.auth.updateUser({ data: { display_name: desiredName } });
        if (metaUpdate.error) throw metaUpdate.error;
      }
      lastSig = signature(user);
    } catch (e) {
      console.warn('VocabHub public profile sync failed:', e);
    } finally { busy = false; }
  }

  window.pubSync = sync;
  setInterval(() => sync(false), 7000);
  setTimeout(() => sync(false), 2500);
})();
