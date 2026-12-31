// Фейковый Firestore для тестов v3: документы в localStorage (общий для всех вкладок = «облако»),
// слушатели срабатывают и в своей вкладке, и в других (через событие storage).
(function(){
  const KEY = '__fakefs';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
  if (!localStorage.getItem(KEY) && window.__SAMPLE) save({ main_state: window.__SAMPLE });
  window.__fakeWrites = 0;
  const listeners = {};
  const clone = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const fire = (id) => (listeners[id] || []).forEach(cb => { const db = load(); setTimeout(() => cb(mkSnap(id, db[id])), 5); });
  function mkSnap(id, d){ return { id, exists: d !== undefined, data: () => clone(d), metadata: {} }; }
  window.addEventListener('storage', (e) => { if (e.key !== KEY) return; const a = JSON.parse(e.oldValue || '{}'), b = JSON.parse(e.newValue || '{}'); Object.keys(listeners).forEach(id => { if (JSON.stringify(a[id]) !== JSON.stringify(b[id])) fire(id); }); });
  function setDoc(id, v, opt){ const db = load(); db[id] = opt && opt.merge ? { ...(db[id] || {}), ...clone(v) } : clone(v); save(db); window.__fakeWrites++; fire(id); }
  function delDoc(id){ const db = load(); delete db[id]; save(db); fire(id); }
  const docRef = (id) => ({
    id,
    get: () => Promise.resolve(mkSnap(id, load()[id])),
    set: (v, opt) => { setDoc(id, v, opt); return Promise.resolve(); },
    delete: () => { delDoc(id); return Promise.resolve(); },
    onSnapshot(cb){ (listeners[id] = listeners[id] || []).push(cb); setTimeout(() => cb(mkSnap(id, load()[id])), 10); return () => { listeners[id] = listeners[id].filter(x => x !== cb); }; }
  });
  const query = (conds) => ({
    where(f, op, val){ return query([...conds, [op, val]]); },
    get(){ const db = load(); const docs = Object.keys(db).filter(id => conds.every(([op, v]) => op === '>=' ? id >= v : op === '<' ? id < v : true)).map(id => ({ id, data: () => clone(db[id]) })); return Promise.resolve({ docs }); }
  });
  const fs = {
    collection: () => ({ doc: docRef, where(f, op, v){ return query([[op, v]]); } }),
    batch(){ const ops = []; return { set(ref, v){ ops.push([ref.id, v]); }, commit(){ ops.forEach(([id, v]) => setDoc(id, v)); return Promise.resolve(); } }; },
    async runTransaction(fn){
      const writes = [];
      const tx = { get: (ref) => Promise.resolve(mkSnap(ref.id, load()[ref.id])), set: (ref, v) => writes.push([ref.id, v]) };
      if (window.__fakeTxDelay) await new Promise(r => setTimeout(r, window.__fakeTxDelay));
      const r = await fn(tx);
      writes.forEach(([id, v]) => setDoc(id, v));
      return r;
    }
  };
  window.firebase = {
    initializeApp(){},
    auth: Object.assign(() => ({
      getRedirectResult: () => Promise.resolve(),
      onAuthStateChanged(cb){ setTimeout(() => cb({ email:'cyberwolf15@gmail.com', displayName:'Peto Avetisyan', photoURL:'' }), 30); },
      signOut(){}, signInWithPopup(){ return Promise.resolve(); }
    }), { GoogleAuthProvider: function(){ this.setCustomParameters = () => {}; this.addScope = () => {}; } }),
    firestore: Object.assign(() => fs, { FieldPath: { documentId: () => '__id__' } })
  };
  window.__fakeDb = { load, setDoc };
})();
