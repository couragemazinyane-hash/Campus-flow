// CampusFlow AI support — Vercel Function. POST /api/chat {message, history?}
// Env: GEMINI_API_KEY (required), GEMINI_MODEL (optional, default gemini-2.5-flash)

const PAGES = {
  '/index.html': 'Home',
  '/services.html': 'Book a service (tutoring, cleaning, repairs, etc.)',
  '/providers.html': 'Browse service providers (Zambia, Zimbabwe, South Africa)',
  '/list.html': 'List your own service / become a provider',
  '/marketplace.html': 'Student marketplace — buy and sell items',
  '/boardinghouse.html': 'Find boarding houses / accommodation',
  '/transport.html': 'Transport options',
  '/loans.html': 'Loans and soft loans',
  '/exchange.html': 'Currency exchange rates (ZMW, ZAR, USD)',
  '/chat.html': 'Live chat with other users',
  '/ratings.html': 'Ratings of providers',
  '/reviews.html': 'Student reviews',
  '/campus.html': 'Campus life and all campuses',
  '/eden.html': 'Eden University campus life',
  '/advertise.html': 'Advertise on CampusFlow',
  '/support.html': 'Support and contact',
  '/accounts.html': 'Sign in, register, and my account / bookings',
  '/privacy.html': 'Privacy policy'
};

const SYSTEM = `You are the CampusFlow support assistant. CampusFlow is a student-powered services marketplace operating in Zambia, Zimbabwe and South Africa. Students can book services, find providers, buy and sell on the marketplace, find boarding houses, check transport and exchange rates, and providers can list their services.
Rules:
- Answer briefly (max 3 short sentences) in plain, friendly language. Match the user's language if it is not English.
- Only state facts you were given here. Do not invent prices, policies, phone numbers or dates. If you don't know, say so and point to the Support page.
- Never ask for or accept passwords, card numbers or mobile money PINs. If the user shares any, tell them not to.
- If the user wants to go somewhere or the answer lives on a specific page, set "path" to exactly one of these paths, otherwise set "path" to "".
Pages:
${Object.entries(PAGES).map(([p, d]) => `${p} — ${d}`).join('\n')}
How-tos: To become a provider, create an account then open "List a Service". To book, open "Book a Service" or a provider's profile. Payments support mobile money (Airtel Money, MTN MoMo, EcoCash) via Flutterwave.
Respond ONLY as JSON: {"reply": string, "path": string}.`;

const hits = new Map(); // best-effort per-instance rate limit
function limited(ip) {
  const now = Date.now(), win = 60_000, max = 8;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  if (origin) {
    try {
      const originHost = new URL(origin).hostname;
      const isAllowed = origin.endsWith('//' + host) || 
        /(^|\.)campus-flow\.online$/.test(originHost) || 
        /(^|\.)run\.app$/.test(originHost) || 
        originHost === 'localhost' || 
        originHost === '127.0.0.1';
      if (!isAllowed) {
        return res.status(403).json({ error: 'Forbidden' });
      }
    } catch {
      // If parsing fails, allow same-host
    }
  }

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).json({ reply: 'You are sending messages too fast — please wait a minute.', path: '' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const message = String(body?.message || '').trim().slice(0, 500);
  if (!message) return res.status(400).json({ error: 'message required' });

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error('GEMINI_API_KEY is not set');
    return res.status(200).json({ reply: 'Support chat is being set up. Please use the Support page for now.', path: '/support.html' });
  }

  const history = Array.isArray(body?.history) ? body.history.slice(-6) : [];
  const contents = [
    ...history.filter(h => h && typeof h.text === 'string' && (h.role === 'user' || h.role === 'model'))
      .map(h => ({ role: h.role, parts: [{ text: h.text.slice(0, 500) }] })),
    { role: 'user', parts: [{ text: message }] }
  ];

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 400,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: { reply: { type: 'STRING' }, path: { type: 'STRING' } },
            required: ['reply', 'path']
          },
          thinkingConfig: { thinkingBudget: 0 }
        }
      })
    });
    if (!r.ok) {
      console.error('Gemini API error', r.status, (await r.text()).slice(0, 500));
      return res.status(200).json({ reply: 'Something went wrong on our end — try again shortly.', path: '' });
    }
    const data = await r.json();
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    let out; try { out = JSON.parse(text); } catch { out = { reply: text.slice(0, 400), path: '' }; }
    const path = typeof out.path === 'string' && PAGES[out.path] ? out.path : '';
    return res.status(200).json({ reply: String(out.reply || '').slice(0, 600) || 'Sorry, I did not get that — could you rephrase?', path });
  } catch (e) {
    console.error('Fetch to Gemini threw', e && e.message);
    return res.status(200).json({ reply: 'Something went wrong on our end — try again shortly.', path: '' });
  }
}
