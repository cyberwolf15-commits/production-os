    function showErrorBanner(msg) {
      const b = document.getElementById('errorBanner');
      const t = document.getElementById('errorBannerText');
      if (b && t) {
        t.textContent = msg;
        b.classList.remove('hidden');
        b.classList.add('flex');
      }
    }

    window.onerror = function (msg, src, line) {
      if (String(msg).includes('ResizeObserver') || String(msg) === 'Script error.') return false;
      showErrorBanner(`Ошибка: ${msg} (стр. ${line})`);
      return false;
    };

    const OWNER_EMAIL = 'cyberwolf15@gmail.com';
    const LOCAL_CACHE_KEY = 'production_os_v3app_cache';

    const firebaseConfig = {
      apiKey: "AIzaSyCf8uyEmsEjwCYKA0YM-RP0e71bU468c8o",
      authDomain: "production-os-ed70a.firebaseapp.com",
      projectId: "production-os-ed70a",
      storageBucket: "production-os-ed70a.firebasestorage.app",
      messagingSenderId: "913742404778",
      appId: "1:913742404778:web:1dea2d66c79e06faccc4d3"
    };

    firebase.initializeApp(firebaseConfig);
    const fbAuth = firebase.auth();
    const fbDb = firebase.firestore();

    const cloud = {
      user: null,
      status: 'connecting',
      unsub: null,
      trackerUnsub: null,
      saveTimer: null,
      isRemoteApply: false,
      lastWriteId: '',
      gcalToken: sessionStorage.getItem('pos_gcal_token') || ''
    };

    let pcTracker = null;
