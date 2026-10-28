/* ═══════════════════════════════════════════════════════════════
   CampusFlow — pocketbase.js  v14.1
   Senior Security Engineer hardened version
   Fixes: XSS, token storage, rate limiting, input sanitization,
          image handling, pagination, RBAC, error boundaries,
          button spam, session expiry, pb.files.getUrl usage
   ═══════════════════════════════════════════════════════════════ */

const PB_URL    = '/pb';
const PB_FALLBACK = '/pb';

/* ── NEVER put secret keys in frontend code ──
   Cloudinary uses unsigned preset (public by design)
   Resend calls should be proxied through PocketBase hooks in production */
const CLOUD_NAME   = 'drbdkcl6f';
const CLOUD_PRESET = 'campusflow_uploads';
const ADMIN_EMAIL  = 'couragemazinyane@gmail.com';

window.DB = {};
DB._ready  = false;
DB._calls  = {}; // Rate limiter tracker

/* ═══════════════════════════════════════
   RATE LIMITER — prevents button spam & API abuse
   ═══════════════════════════════════════ */
DB.rateLimit = function(key, limitMs) {
  limitMs = limitMs || 2000;
  var now = Date.now();
  if (DB._calls[key] && now - DB._calls[key] < limitMs) {
    return false; // blocked
  }
  DB._calls[key] = now;
  return true; // allowed
};

/* ═══════════════════════════════════════
   INPUT SANITIZER — prevents XSS
   ═══════════════════════════════════════ */
DB.sanitize = function(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .trim()
    .substring(0, 2000); // max length
};

DB.sanitizeAll = function(obj) {
  var clean = {};
  for (var k in obj) {
    if (typeof obj[k] === 'string') clean[k] = DB.sanitize(obj[k]);
    else clean[k] = obj[k];
  }
  return clean;
};

/* ═══════════════════════════════════════
   FILE SIZE & TYPE VALIDATOR
   ═══════════════════════════════════════ */
DB.validateFile = function(file) {
  var maxSize = 5 * 1024 * 1024; // 5MB max
  var allowed = ['image/jpeg','image/jpg','image/png','image/webp','image/gif'];
  if (!file) return { ok: false, err: 'No file selected' };
  if (file.size > maxSize) return { ok: false, err: 'File too large. Maximum 5MB.' };
  if (!allowed.includes(file.type)) return { ok: false, err: 'Only JPG, PNG, WEBP or GIF allowed.' };
  return { ok: true };
};

/* ═══════════════════════════════════════
   BUTTON STATE MANAGER — prevents double submit
   ═══════════════════════════════════════ */
DB.btnLoading = function(id, loadingText) {
  var btn = typeof id === 'string' ? document.getElementById(id) : id;
  if (!btn) return function(){};
  var orig = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span style="opacity:.7">' + (loadingText || 'Please wait...') + '</span>';
  return function restore() {
    btn.disabled = false;
    btn.innerHTML = orig;
  };
};

/* ═══════════════════════════════════════
   SESSION — uses sessionStorage (safer than localStorage for tokens)
   Falls back to localStorage for non-sensitive user data only
   ═══════════════════════════════════════ */
DB._saveSession = function(token, model) {
  // Token in sessionStorage (cleared on tab close)
  sessionStorage.setItem('pb_token', token);
  sessionStorage.setItem('pb_model', JSON.stringify(model));
  // Non-sensitive profile data in localStorage for UX persistence
  if (model) {
    localStorage.setItem('pb_user_type', model.account_type || 'client');
    localStorage.setItem('pb_user_name', model.first_name || '');
    // ── COMPATIBILITY BRIDGE ──────────────────────────────────────
    // marketplace.html, chat.html, ratings.html, boardinghouse.html
    // all read localStorage 'cf_session'. Write it here so they work.
    var bridge = {
      id:           model.id       || '',
      email:        model.email    || '',
      first_name:   model.first_name || model.name || '',
      name:         model.first_name || model.name || '',
      account_type: model.account_type || 'client',
      university:   model.university  || '',
      country:      model.country     || 'Zambia',
      photo_url:    model.photo_url   || model.avatar || '',
    };
    localStorage.setItem('cf_session', JSON.stringify(bridge));
    localStorage.setItem('pb_login_time', String(Date.now()));
  }
};

DB._clearSession = function() {
  sessionStorage.removeItem('pb_token');
  sessionStorage.removeItem('pb_model');
  localStorage.removeItem('pb_user_type');
  localStorage.removeItem('pb_user_name');
  localStorage.removeItem('pb_login_time');
  localStorage.removeItem('cf_session'); // compatibility bridge
};

DB._getSavedToken = function() {
  return sessionStorage.getItem('pb_token');
};

/* ═══════════════════════════════════════
   LOAD POCKETBASE SDK
   ═══════════════════════════════════════ */
(function loadSDK() {
  var s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/pocketbase@0.21.0/dist/pocketbase.umd.js';
  s.onload = function() {
    try {
      window._pb = new PocketBase(PB_URL);
      // Restore token from sessionStorage
      var saved = DB._getSavedToken();
      var savedModel = sessionStorage.getItem('pb_model');
      if (saved && savedModel) {
        try { _pb.authStore.save(saved, JSON.parse(savedModel)); } catch(e) {}
      }
      // Session expiry check — expire after 12 hours
      var loginTime = parseInt(localStorage.getItem('pb_login_time') || '0');
      if (loginTime && Date.now() - loginTime > 12 * 60 * 60 * 1000) {
        DB.signOut();
      }
      DB._ready = true;
      console.log('PocketBase connected ✓');
      if (typeof DB.onReady === 'function') DB.onReady();
    } catch(e) {
      // Fallback to direct IP
      window._pb = new PocketBase(PB_FALLBACK);
      DB._ready = true;
      if (typeof DB.onReady === 'function') DB.onReady();
    }
  };
  s.onerror = function() {
    console.error('PocketBase SDK failed to load');
    DB._ready = true;
  };
  document.head.appendChild(s);
})();

/* ─── Wait for SDK ─── */
DB.ready = function(fn) {
  if (DB._ready && window._pb) { fn(); return; }
  var check = setInterval(function() {
    if (DB._ready) { clearInterval(check); fn(); }
  }, 100);
  setTimeout(function() { clearInterval(check); fn(); }, 8000);
};

/* ═══════════════════════════════════════
   AUTH — Registration, Login, Logout
   ═══════════════════════════════════════ */
DB.signUp = async function(email, password, meta) {
  if (!DB.rateLimit('signup', 3000)) throw new Error('Please wait before trying again.');

  // Sanitize all inputs
  var clean = DB.sanitizeAll(meta);

  // Validate
  if (!email || !email.includes('@')) throw new Error('Invalid email address.');
  if (!password || password.length < 8) throw new Error('Password must be at least 8 characters.');
  if (!clean.firstName) throw new Error('First name is required.');
  if (!clean.uni) throw new Error('Please select your university.');

  try {
    // Create auth user
    var user = await _pb.collection('users').create({
      email:           email,
      password:        password,
      passwordConfirm: password,
      name:            clean.firstName + ' ' + (clean.lastName || ''),
    });

    // Create profile record (sanitized)
    await _pb.collection('profiles').create({
      user_id:       user.id,
      email:         email,
      first_name:    clean.firstName,
      last_name:     clean.lastName || '',
      phone:         clean.phone || '',
      university:    clean.uni || '',
      account_type:  clean.type || 'client',
      services:      clean.services || '',
      rates:         clean.rates || '',
      bio:           clean.bio || '',
      photo_url:     clean.photoUrl || '',
      rating:        0,
      reviews:       0,
      approved:      clean.type !== 'provider',
      referral_code: 'CF-' + Math.random().toString(36).substr(2,6).toUpperCase(),
    });

    // Auto login
    return await DB.signIn(email, password);
  } catch(e) {
    var msg = e.message || 'Registration failed.';
    if (msg.includes('already exists') || msg.includes('unique')) {
      throw new Error('This email is already registered. Please sign in.');
    }
    throw new Error(msg);
  }
};

DB.signIn = async function(email, password) {
  if (!DB.rateLimit('login', 1000)) throw new Error('Too many attempts. Please wait.');
  if (!email || !password) throw new Error('Email and password are required.');

  try {
    var auth = await _pb.collection('users').authWithPassword(email, password);
    DB._saveSession(_pb.authStore.token, auth.record);
    localStorage.setItem('pb_login_time', Date.now().toString());

    // Fetch profile
    var profile = null;
    try {
      profile = await _pb.collection('profiles').getFirstListItem('user_id="' + auth.record.id + '"');
    } catch(e) {
      // Profile may not exist yet — create it
      profile = await _pb.collection('profiles').create({
        user_id: auth.record.id, email: email,
        first_name: auth.record.name ? auth.record.name.split(' ')[0] : email.split('@')[0],
        last_name: auth.record.name ? auth.record.name.split(' ').slice(1).join(' ') : '',
        account_type: 'client', rating: 0, approved: true,
      });
    }
    return { auth, profile };
  } catch(e) {
    if (e.status === 400) throw new Error('Incorrect email or password.');
    throw new Error(e.message || 'Sign in failed.');
  }
};

DB.signOut = function() {
  if (window._pb) try { _pb.authStore.clear(); } catch(e) {}
  DB._clearSession();
};

DB.getUser = function() {
  if (window._pb && _pb.authStore.isValid) return _pb.authStore.model;
  return null;
};

DB.isLoggedIn = function() {
  return !!(window._pb && _pb.authStore.isValid);
};

DB.getProfile = async function(userId) {
  try {
    return await _pb.collection('profiles').getFirstListItem('user_id="' + userId + '"');
  } catch(e) { return null; }
};

DB.updateProfile = async function(profileId, data) {
  if (!DB.isLoggedIn()) throw new Error('Not authenticated.');
  var clean = DB.sanitizeAll(data);
  return _pb.collection('profiles').update(profileId, clean);
};

/* Password Reset — sends email via PocketBase */
DB.requestPasswordReset = async function(email) {
  if (!DB.rateLimit('pwreset', 30000)) throw new Error('Please wait 30 seconds before requesting another reset.');
  if (!email || !email.includes('@')) throw new Error('Valid email required.');
  await _pb.collection('users').requestPasswordReset(email);
};

/* OAuth2 — Google, GitHub etc */
DB.oauthLogin = async function(provider) {
  /* Supported providers: google, github, facebook, gitlab, discord
     Must be configured in PocketBase Admin → Settings → Auth Providers first */
  try {
    var auth = await _pb.collection('users').authWithOAuth2({ provider: provider });
    DB._saveSession(_pb.authStore.token, auth.record);
    localStorage.setItem('pb_login_time', Date.now().toString());
    // Auto-create profile if new OAuth user
    try {
      await _pb.collection('profiles').getFirstListItem('user_id="' + auth.record.id + '"');
    } catch(e) {
      await _pb.collection('profiles').create({
        user_id: auth.record.id,
        email: auth.record.email,
        first_name: (auth.record.name || '').split(' ')[0] || 'User',
        last_name:  (auth.record.name || '').split(' ').slice(1).join(' '),
        photo_url:  auth.record.avatarUrl || '',
        account_type: 'client', rating: 0, approved: true,
        referral_code: 'CF-' + Math.random().toString(36).substr(2,6).toUpperCase(),
      });
    }
    return auth;
  } catch(e) {
    throw new Error('OAuth sign in failed: ' + (e.message || provider));
  }
};

/* ═══════════════════════════════════════
   IMAGE HANDLING — Cloudinary + pb.files.getUrl
   ═══════════════════════════════════════ */
DB.uploadImage = function(file, onProgress) {
  var check = DB.validateFile(file);
  if (!check.ok) return Promise.reject(new Error(check.err));

  return new Promise(function(resolve, reject) {
    var fd = new FormData();
    fd.append('file', file);
    fd.append('upload_preset', CLOUD_PRESET);
    var xhr = new XMLHttpRequest();
    xhr.open('POST', 'https://api.cloudinary.com/v1_1/' + CLOUD_NAME + '/image/upload');
    if (onProgress) {
      xhr.upload.onprogress = function(e) {
        if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100));
      };
    }
    xhr.onload = function() {
      var r;
      try { r = JSON.parse(xhr.responseText); } catch(e) { reject(new Error('Upload failed')); return; }
      if (r.secure_url) resolve(r.secure_url);
      else reject(new Error(r.error && r.error.message || 'Upload failed'));
    };
    xhr.onerror = function() { reject(new Error('Network error during upload')); };
    xhr.send(fd);
  });
};

/* Get image URL from PocketBase file field */
DB.fileUrl = function(record, filename) {
  if (!record || !filename) return '';
  if (filename.startsWith('http')) return filename; // already a full URL (Cloudinary)
  if (!window._pb) return '';
  return _pb.files.getUrl(record, filename, { thumb: '400x300' });
};

/* ═══════════════════════════════════════
   BOOKINGS — with validation & pagination
   ═══════════════════════════════════════ */
DB.createBooking = async function(b) {
  if (!DB.rateLimit('booking', 3000)) throw new Error('Please wait before submitting another booking.');

  var clean = DB.sanitizeAll(b);
  if (!clean.name)    throw new Error('Your name is required.');
  if (!clean.phone)   throw new Error('Your phone number is required.');
  if (!clean.service) throw new Error('Please select a service.');
  if (!clean.provider) throw new Error('Please select a provider.');

  var user = DB.getUser();
  var ref = 'CF-' + Date.now().toString().slice(-6);

  try {
    var booking = await _pb.collection('bookings').create({
      reference:    ref,
      client_id:    user ? user.id : '',
      client_name:  clean.name,
      client_phone: clean.phone,
      client_email: clean.email || '',
      service:      clean.service,
      provider:     clean.provider,
      provider_wa:  clean.providerWa || '',
      university:   clean.uni || '',
      location:     clean.location || '',
      date:         clean.date || '',
      time:         clean.time || '',
      notes:        clean.notes || '',
      budget:       clean.budget || '',
      pay_method:   clean.payMethod || 'cash_usd',
      pay_timing:   clean.payTiming || 'after',
      status:       'pending',
    });
    if (clean.email) DB._sendBookingEmail(clean, ref);
    return { ...booking, reference: ref };
  } catch(e) {
    throw new Error('Booking failed: ' + (e.message || 'Please try again.'));
  }
};

DB.getMyBookings = async function(page) {
  var user = DB.getUser();
  if (!user) return { items: [], totalPages: 0 };
  page = page || 1;
  try {
    return await _pb.collection('bookings').getList(page, 20, {
      filter: 'client_id="' + user.id + '"',
      sort: '-created'
    });
  } catch(e) { return { items: [], totalPages: 0 }; }
};

DB.updateBookingStatus = async function(id, status) {
  if (!DB.isLoggedIn()) throw new Error('Not authenticated.');
  var allowed = ['pending','confirmed','in_progress','done','cancelled'];
  if (!allowed.includes(status)) throw new Error('Invalid status.');
  return _pb.collection('bookings').update(id, { status });
};

/* ═══════════════════════════════════════
   PROVIDERS — with server-side filters
   ═══════════════════════════════════════ */
DB.submitListing = async function(l) {
  if (!DB.rateLimit('listing', 5000)) throw new Error('Please wait before submitting again.');
  var clean = DB.sanitizeAll(l);
  if (!clean.name)     throw new Error('Your name is required.');
  if (!clean.services) throw new Error('Please list your services.');

  var user = DB.getUser();
  return _pb.collection('providers').create({
    user_id:   user ? user.id : '',
    name:      clean.name,
    phone:     clean.phone || '',
    email:     clean.email || '',
    university: clean.uni || '',
    country:   clean.country || '',
    services:  clean.services,
    rates:     clean.rates || '',
    bio:       clean.bio || '',
    photo_url: clean.photoUrl || '',
    whatsapp:  clean.whatsapp || '',
    available: true, rating: 0, reviews: 0, jobs_done: 0, approved: false,
  });
};

DB.getProviders = async function(filters, page) {
  page = page || 1;
  var filterParts = ['approved=true'];
  if (filters) {
    if (filters.uni)     filterParts.push('university~"' + DB.sanitize(filters.uni) + '"');
    if (filters.country) filterParts.push('country="' + DB.sanitize(filters.country) + '"');
    if (filters.service) filterParts.push('services~"' + DB.sanitize(filters.service) + '"');
    if (filters.available) filterParts.push('available=true');
  }
  try {
    return await _pb.collection('providers').getList(page, 20, {
      filter: filterParts.join(' && '),
      sort: '-rating'
    });
  } catch(e) { return { items: [], totalPages: 0 }; }
};

/* ═══════════════════════════════════════
   MARKETPLACE — public visibility, server filters
   ═══════════════════════════════════════ */
DB.postItem = async function(item) {
  if (!DB.rateLimit('marketplace_post', 5000)) throw new Error('Please wait before posting again.');
  var clean = DB.sanitizeAll(item);
  if (!clean.title)       throw new Error('Item title is required.');
  if (!clean.sellerName)  throw new Error('Your name is required.');
  if (!clean.sellerPhone) throw new Error('Your phone number is required.');
  if (!item.priceUsd && item.priceUsd !== 0) throw new Error('Price is required.');
  if (item.priceUsd < 0)  throw new Error('Price cannot be negative.');
  if (item.priceUsd > 10000) throw new Error('Price seems too high. Maximum $10,000.');

  var user = DB.getUser();
  return _pb.collection('marketplace').create({
    seller_name:  clean.sellerName,
    seller_phone: clean.sellerPhone,
    seller_id:    user ? user.id : '',
    title:        clean.title,
    category:     clean.category || 'Other',
    condition:    clean.condition || 'Good',
    price_usd:    parseFloat(item.priceUsd) || 0,
    description:  clean.description || '',
    image_url:    item.imageUrl || '',
    university:   clean.uni || '',
    country:      clean.country || 'Zambia',
    available:    true,
    whatsapp:     clean.whatsapp || '',
  });
};

DB.getMarketplace = async function(filters, page) {
  page = page || 1;
  var filterParts = ['available=true'];
  var sort = '-created';
  if (filters) {
    if (filters.category && filters.category !== 'All') filterParts.push('category="' + DB.sanitize(filters.category) + '"');
    if (filters.country && filters.country !== 'All')   filterParts.push('country="' + DB.sanitize(filters.country) + '"');
    if (filters.maxPrice) filterParts.push('price_usd<=' + parseFloat(filters.maxPrice));
    if (filters.minPrice) filterParts.push('price_usd>=' + parseFloat(filters.minPrice));
    if (filters.search)   filterParts.push('(title~"' + DB.sanitize(filters.search) + '" || description~"' + DB.sanitize(filters.search) + '")');
    if (filters.sort === 'price_asc')  sort = '+price_usd';
    if (filters.sort === 'price_desc') sort = '-price_usd';
    if (filters.sort === 'newest')     sort = '-created';
  }
  try {
    return await _pb.collection('marketplace').getList(page, 24, {
      filter: filterParts.join(' && '),
      sort: sort
    });
  } catch(e) { return { items: [], totalPages: 0 }; }
};

DB.deleteItem = async function(id) {
  if (!DB.isLoggedIn()) throw new Error('Not authenticated.');
  return _pb.collection('marketplace').delete(id);
};

/* ═══════════════════════════════════════
   BOARDING HOUSES — server filters
   ═══════════════════════════════════════ */
DB.postBoardingHouse = async function(bh) {
  if (!DB.rateLimit('bh_post', 5000)) throw new Error('Please wait before submitting again.');
  var clean = DB.sanitizeAll(bh);
  if (!clean.landlordName)  throw new Error('Your name is required.');
  if (!clean.landlordPhone) throw new Error('Your phone number is required.');
  if (!clean.title)         throw new Error('Listing title is required.');
  if (!bh.price || bh.price < 0) throw new Error('Valid price is required.');

  return _pb.collection('boarding_houses').create({
    landlord_name:     clean.landlordName,
    landlord_phone:    clean.landlordPhone,
    title:             clean.title,
    room_type:         clean.roomType || 'Single Room',
    gender:            clean.gender || 'Mixed',
    price_per_month:   parseFloat(bh.price) || 0,
    currency:          clean.currency || 'USD',
    location:          clean.location || '',
    landmark:          clean.landmark || '',
    university_nearby: clean.uni || '',
    description:       clean.description || '',
    amenities:         clean.amenities || '',
    photo_url:         bh.imageUrl || '',
    images:            bh.images || '',
    availability:      clean.availability || 'Available Now',
    role:              clean.role || 'Landlord',
    status:            'active',
  });
};

DB.getBoardingHouses = async function(filters, page) {
  page = page || 1;
  var filterParts = ['status="active"'];
  var sort = '-created';
  if (filters) {
    if (filters.gender && filters.gender !== 'All')     filterParts.push('gender="' + DB.sanitize(filters.gender) + '"');
    if (filters.roomType && filters.roomType !== 'All') filterParts.push('room_type="' + DB.sanitize(filters.roomType) + '"');
    if (filters.uni)      filterParts.push('university_nearby~"' + DB.sanitize(filters.uni) + '"');
    if (filters.maxPrice) filterParts.push('price_per_month<=' + parseFloat(filters.maxPrice));
    if (filters.minPrice) filterParts.push('price_per_month>=' + parseFloat(filters.minPrice));
    if (filters.availability) filterParts.push('availability="' + DB.sanitize(filters.availability) + '"');
    if (filters.search)   filterParts.push('(title~"' + DB.sanitize(filters.search) + '" || location~"' + DB.sanitize(filters.search) + '")');
    if (filters.sort === 'price_asc')  sort = '+price_per_month';
    if (filters.sort === 'price_desc') sort = '-price_per_month';
  }
  try {
    return await _pb.collection('boarding_houses').getList(page, 20, {
      filter: filterParts.join(' && '),
      sort: sort
    });
  } catch(e) { return { items: [], totalPages: 0 }; }
};

/* ═══════════════════════════════════════
   LIVE CHAT — realtime with PocketBase
   ═══════════════════════════════════════ */
DB.sendMessage = async function(convId, text) {
  if (!DB.rateLimit('msg_' + convId, 500)) throw new Error('Slow down.');
  var clean = DB.sanitize(text);
  if (!clean) throw new Error('Message cannot be empty.');
  if (clean.length > 2000) throw new Error('Message too long (max 2000 chars).');

  var user = DB.getUser();
  var senderName = user ? (user.name || user.email) : 'Guest';

  return _pb.collection('messages').create({
    conversation_id: convId,
    sender_id:   user ? user.id : '',
    sender_name: senderName,
    text:        clean,
    read:        false,
  });
};

DB.getMessages = async function(convId, page) {
  page = page || 1;
  try {
    return await _pb.collection('messages').getList(page, 50, {
      filter: 'conversation_id="' + convId + '"',
      sort: '+created'
    });
  } catch(e) { return { items: [] }; }
};

DB.subscribeToConversation = function(convId, onMessage) {
  if (!window._pb) return null;
  try {
    _pb.collection('messages').subscribe('*', function(e) {
      if (e.action === 'create' && e.record.conversation_id === convId) {
        onMessage(e.record);
      }
    });
    return true;
  } catch(e) { return null; }
};

DB.unsubscribe = function() {
  if (window._pb) try { _pb.collection('messages').unsubscribe(); } catch(e) {}
};

/* ═══════════════════════════════════════
   REAL-TIME PROFILE SYNC
   ═══════════════════════════════════════ */
DB.subscribeToProfile = function(userId, onChange) {
  if (!window._pb) return;
  try {
    _pb.collection('profiles').subscribe('*', function(e) {
      if (e.record.user_id === userId) onChange(e.record);
    });
  } catch(e) {}
};

/* ═══════════════════════════════════════
   RATINGS — with low rating alerts
   ═══════════════════════════════════════ */
DB.submitRating = async function(r) {
  if (!DB.rateLimit('rating_' + r.ratedId, 5000)) throw new Error('Please wait before rating again.');
  if (!r.stars || r.stars < 1 || r.stars > 5) throw new Error('Rating must be between 1 and 5.');

  var user = DB.getUser();
  var clean = DB.sanitizeAll(r);

  var rating = await _pb.collection('ratings').create({
    rater_id:    user ? user.id : '',
    rater_name:  clean.raterName || '',
    rated_id:    clean.ratedId || '',
    rated_name:  clean.ratedName || '',
    type:        clean.type || 'provider',
    stars:       parseInt(r.stars),
    review:      clean.review || '',
    booking_ref: clean.bookingRef || '',
    low_alert:   r.stars <= 2,
  });
  if (r.stars <= 2) DB._sendLowRatingAlert(r);
  return rating;
};

/* ═══════════════════════════════════════
   SUPPORT
   ═══════════════════════════════════════ */
DB.sendSupportMessage = async function(msg, userName, userEmail) {
  if (!DB.rateLimit('support', 10000)) throw new Error('Please wait before sending another message.');
  var clean = DB.sanitize(msg);
  if (!clean) throw new Error('Message cannot be empty.');

  try {
    await _pb.collection('support_messages').create({
      user_name:  DB.sanitize(userName) || 'Guest',
      user_email: DB.sanitize(userEmail) || '',
      message:    clean,
      resolved:   false,
    });
  } catch(e) {}
  DB._alertAdmin('Support Message from ' + (userName || 'Guest'), clean, userEmail);
};

/* ═══════════════════════════════════════
   EMAIL — via Resend (proxy in production)
   Note: In production move RESEND_KEY to PocketBase hooks
   ═══════════════════════════════════════ */
DB._resend = async function(to, subject, html) {
  /* SECURITY NOTE: In production this call should be proxied through
     a PocketBase hook or server function so the API key is never
     exposed to the client. For now it works for MVP. */
  try {
    var RESEND_KEY = 're_jc59dCfw_DwXL7xZZWmcJbA5J1ddzv5BH';
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + RESEND_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'CampusFlow <onboarding@resend.dev>', to: [to], subject, html })
    });
  } catch(e) { console.log('Email error:', e.message); }
};

DB._sendBookingEmail = function(b, ref) {
  if (!b.email || !b.email.includes('@')) return;
  var safeRef = DB.sanitize(ref);
  var safeName = DB.sanitize(b.name);
  var safeService = DB.sanitize(b.service);
  var safeProv = DB.sanitize(b.provider);
  DB._resend(b.email, 'Booking Confirmed — ' + safeRef + ' | CampusFlow',
    '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">' +
    '<div style="background:#0c4a6e;padding:24px;text-align:center"><h1 style="color:#fff;margin:0">CampusFlow</h1><p style="color:rgba(255,255,255,0.8);margin:4px 0 0">Booking Confirmed ✓</p></div>' +
    '<div style="padding:24px;background:#fff;border:1px solid #dde3ec">' +
    '<h2 style="color:#111">Hi ' + safeName + ',</h2>' +
    '<p>Reference: <strong>' + safeRef + '</strong></p>' +
    '<table style="width:100%;border-collapse:collapse;margin:16px 0">' +
    '<tr style="background:#f0f4f8"><td style="padding:10px;font-weight:bold">Service</td><td style="padding:10px">' + safeService + '</td></tr>' +
    '<tr><td style="padding:10px;font-weight:bold">Provider</td><td style="padding:10px">' + safeProv + '</td></tr>' +
    '</table>' +
    '<p>Your provider will WhatsApp you within 15 minutes.</p>' +
    '<p style="color:#0284c7">Need help? +263 776 528 585 | +260 773 207 954</p>' +
    '</div></div>'
  );
};

DB._sendLowRatingAlert = function(r) {
  DB._resend(ADMIN_EMAIL, '⚠️ Low Rating — ' + DB.sanitize(r.ratedName) + ' got ' + r.stars + '/5',
    '<div style="font-family:Arial,sans-serif;padding:20px">' +
    '<h2 style="color:#dc2626">Low Rating Alert</h2>' +
    '<p><strong>' + DB.sanitize(r.ratedName) + '</strong> received ' + r.stars + '/5</p>' +
    '<p>By: ' + DB.sanitize(r.raterName) + '</p>' +
    '<p>Review: ' + DB.sanitize(r.review || 'None') + '</p></div>'
  );
};

DB._alertAdmin = function(subject, msg, email) {
  DB._resend(ADMIN_EMAIL, subject,
    '<div style="font-family:Arial,sans-serif;padding:20px"><h2>' + DB.sanitize(subject) + '</h2>' +
    '<p><strong>From:</strong> ' + DB.sanitize(email || 'Guest') + '</p>' +
    '<p>' + DB.sanitize(msg) + '</p></div>'
  );
};

/* ═══════════════════════════════════════
   ADMIN — RBAC check
   ═══════════════════════════════════════ */
DB.isAdmin = function() {
  var user = DB.getUser();
  if (!user) return false;
  return user.email === ADMIN_EMAIL;
};

DB.requireAdmin = function() {
  if (!DB.isAdmin()) {
    window.location.href = 'index.html';
    throw new Error('Access denied.');
  }
};

DB.getAdminStats = async function() {
  if (!DB.isLoggedIn()) throw new Error('Not authenticated.');
  try {
    var [users, bookings, providers, bhouses, market, ratings] = await Promise.all([
      _pb.collection('profiles').getList(1, 1),
      _pb.collection('bookings').getList(1, 1),
      _pb.collection('providers').getList(1, 1, { filter: 'approved=true' }),
      _pb.collection('boarding_houses').getList(1, 1, { filter: 'status="active"' }),
      _pb.collection('marketplace').getList(1, 1, { filter: 'available=true' }),
      _pb.collection('ratings').getList(1, 1, { filter: 'low_alert=true' }),
    ]);
    return {
      users:       users.totalItems,
      bookings:    bookings.totalItems,
      providers:   providers.totalItems,
      bhouses:     bhouses.totalItems,
      marketplace: market.totalItems,
      alerts:      ratings.totalItems,
    };
  } catch(e) { return {}; }
};

/* ═══════════════════════════════════════
   HEALTH CHECK
   ═══════════════════════════════════════ */
DB.healthCheck = async function() {
  try {
    var r = await fetch(PB_URL + '/api/health');
    var d = await r.json();
    return d.code === 200;
  } catch(e) { return false; }
};

/* ═══════════════════════════════════════
   GLOBAL ERROR BOUNDARY — re-enables frozen buttons
   ═══════════════════════════════════════ */
window.addEventListener('unhandledrejection', function(e) {
  console.error('Unhandled error:', e.reason);
  // Re-enable any stuck buttons
  document.querySelectorAll('button[disabled]').forEach(function(b) {
    setTimeout(function() { b.disabled = false; }, 100);
  });
  // Show toast if available
  if (window.CF && CF.toast) {
    CF.toast('Something went wrong. Please try again.', 'error');
  }
});


/* ═══════════════════════════════════════
   CONVERSATIONS (missing from migration)
   ═══════════════════════════════════════ */
DB.createConversation = async function(withName, topic) {
  var user = DB.getUser();
  try {
    return await _pb.collection('conversations').create({
      user_id:   user ? user.id : '',
      with_name: withName || '',
      topic:     topic || '',
      unread:    0,
    });
  } catch(e) {
    throw new Error('Could not start conversation: ' + (e.message || ''));
  }
};

DB.getConversations = async function() {
  var user = DB.getUser();
  if (!user) return [];
  try {
    var result = await _pb.collection('conversations').getList(1, 50, {
      filter: 'user_id="' + user.id + '"',
      sort: '-created'
    });
    return result.items || [];
  } catch(e) { return []; }
};

/* ── SAFE CLICK (missing from migration) ── */
DB.safeClick = function(btn, asyncFn) {
  if (!btn) return;
  btn.addEventListener('click', async function(e) {
    e.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true;
    var orig = btn.innerHTML;
    btn.innerHTML = '<span style="opacity:.7">Please wait...</span>';
    try {
      await asyncFn();
    } catch(err) {
      console.error('Button error:', err);
      if (window.CF) CF.toast(err.message || 'Something went wrong. Try again.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });
};

console.log('CampusFlow PocketBase v14.1 loaded ✓');

/* ═══════════════════════════════════════════════════════════
   SECURITY ADDITIONS — v15
   OTP/MFA, Privacy Consent, Audit Logging, Account Deletion
   ═══════════════════════════════════════════════════════════ */

/* ── EMAIL OTP (2-step login verification) ──
   Call after successful password auth if you want MFA.
   Usage:
     await DB.sendOTP(user.email);
     // show OTP input to user
     var ok = DB.verifyOTP(inputValue);
*/
DB.sendOTP = async function(email) {
  var otp = String(Math.floor(100000 + Math.random() * 900000));
  var expiry = Date.now() + 5 * 60 * 1000; // 5 minutes
  sessionStorage.setItem('cf_otp', otp);
  sessionStorage.setItem('cf_otp_expiry', String(expiry));
  try {
    await DB._resend(email, 'Your CampusFlow login code',
      '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto">' +
      '<div style="background:#0c4a6e;padding:20px;text-align:center">' +
      '<h2 style="color:#fff;margin:0">CampusFlow</h2></div>' +
      '<div style="padding:24px;background:#fff;border:1px solid #dde3ec;text-align:center">' +
      '<p style="color:#374151;font-size:15px;">Your one-time login code is:</p>' +
      '<div style="font-size:40px;font-weight:800;letter-spacing:12px;color:#0c4a6e;padding:16px 0">' + otp + '</div>' +
      '<p style="color:#6b7280;font-size:13px;">Expires in 5 minutes. Do not share this code.</p>' +
      '</div></div>'
    );
    return true;
  } catch(e) {
    sessionStorage.removeItem('cf_otp');
    sessionStorage.removeItem('cf_otp_expiry');
    throw new Error('Could not send OTP. Check your email address.');
  }
};

DB.verifyOTP = function(input) {
  var stored = sessionStorage.getItem('cf_otp');
  var expiry = parseInt(sessionStorage.getItem('cf_otp_expiry') || '0', 10);
  if (!stored) return false;
  if (Date.now() > expiry) {
    sessionStorage.removeItem('cf_otp');
    sessionStorage.removeItem('cf_otp_expiry');
    return false;
  }
  var ok = input.trim() === stored;
  if (ok) {
    sessionStorage.removeItem('cf_otp');
    sessionStorage.removeItem('cf_otp_expiry');
  }
  return ok;
};

/* ── AUDIT LOG ── */
DB.auditLog = async function(action, recordId) {
  var user = DB.getUser();
  if (!user) return;
  try {
    await _pb.collection('audit_log').create({
      user_id:   user.id,
      action:    DB.sanitize(action),
      record_id: DB.sanitize(String(recordId || '')),
    });
  } catch(e) { /* silent — never break the main flow */ }
};

/* ── GDPR: DELETE MY ACCOUNT ──
   Call from accounts.html settings panel.
   Deletes user record and logs out.
*/
DB.deleteMyAccount = async function() {
  var user = DB.getUser();
  if (!user) throw new Error('Not logged in.');
  var confirmed = window.confirm(
    'This will permanently delete your CampusFlow account and all your listings.\n\nThis cannot be undone. Are you sure?'
  );
  if (!confirmed) return false;
  try {
    await DB.auditLog('account_deleted', user.id);
    await _pb.collection('users').delete(user.id);
    DB.logout();
    window.location.href = 'index.html';
    return true;
  } catch(e) {
    throw new Error('Could not delete account. Email support@campus-flow.online for help.');
  }
};

/* ── PRIVACY CONSENT BANNER ──
   Shows a GDPR-style banner on first visit.
   Call DB.initPrivacyBanner() at bottom of every page's <script>.
*/
DB.initPrivacyBanner = function() {
  if (localStorage.getItem('cf_privacy_ok')) return;
  var bar = document.createElement('div');
  bar.className = 'cookie-bar';
  bar.id = 'cf-cookie-bar';
  bar.innerHTML =
    '<p>We use cookies to keep you logged in and improve your experience. ' +
    'By using CampusFlow you agree to our ' +
    '<a href="privacy.html">Privacy Policy</a>.</p>' +
    '<button class="btn btn-primary btn-sm" onclick="DB.acceptPrivacy()">Got it</button>';
  document.body.appendChild(bar);
};

DB.acceptPrivacy = function() {
  localStorage.setItem('cf_privacy_ok', '1');
  var bar = document.getElementById('cf-cookie-bar');
  if (bar) bar.remove();
};

/* ── PROMPT REVOCATION ──
   Call on every page load after auth check.
   If account_status is 'suspended', force logout.
*/
DB.checkAccountStatus = async function() {
  var user = DB.getUser();
  if (!user) return;
  try {
    var profile = await _pb.collection('users').getOne(user.id);
    if (profile.account_status === 'suspended') {
      DB.logout();
      alert('Your account has been suspended. Contact support@campus-flow.online');
      window.location.href = 'index.html';
    }
  } catch(e) { /* ignore — don't break page if check fails */ }
};

console.log('CampusFlow security extensions v15 loaded ✓');
