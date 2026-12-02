// ---------------------------------------------------------------------------
// S.I. Designs — page driver (restored 2026-12-01, Henry's direct order:
// "put a brain in my sites' avatars").
//
// The page (godworld.org/si-designs/) is a renderer: it exposes
// window.SIAvatar (speak / cancel / isSpeaking) and waits for a driver.
// The original live-connection stack that was supposed to drive it never
// landed on the site — every /js/*.js file 404'd — so the avatar sat
// stagnant with no brain. This driver gives the page the same working
// brain every turned-on store carries (the Anodyne pattern, per
// ARCHITECTURE.md): one tap anywhere enters the store, the avatar greets
// the visitor out loud with the locked greeting and a short spiel of
// verified public facts, then listens — visitor speech is relayed to the
// shared live brain through the Cloudflare door
// (POST godworld.org/api/chat, the only door; no keys ever appear in a
// page) and the verified answers are spoken sentence by sentence through
// the page's own voice (window.SIAvatar). Talking over it (speech or
// another tap) stops it instantly (barge-in). The scripted spiel below
// is the floor: if the brain is unreachable, the avatar says so plainly
// and the greeting + spiel still stand.
// ---------------------------------------------------------------------------
(function () {
  'use strict';

  var CHAT_URL = 'https://godworld.org/api/chat';
  var GREETING = "Welcome to Super Intelligent Designs. I'm theTruth AI, the digital twin of Henry the Truth Kennemore. How can I help you today?";
  var BRAIN_DOWN_LINE = "Sorry — my connection isn't reachable just this second. Give me a moment and ask me again.";
  var SPIEL = [
    "Super Intelligent Designs builds conversational avatar storefronts for small businesses — and your first website is free.",
    "Turning on the full interactive avatar version is a one-time $100 activation. Not a subscription, and there are no tiers.",
    "Activation is paid on Stripe's own secure page — the link is right at the bottom of this page. You never pay on this site, and I will never ask you for a card number.",
    "Ask me anything about getting your business its own storefront — or just tell me about your business, and we can start your free consultation."
  ];

  var entered = false;
  var streaming = false;
  var streamController = null;
  var recognition = null;
  var sessionId = 'si-designs-' + Array.from(crypto.getRandomValues(new Uint8Array(12)))
    .map(function (b) { return 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]; }).join('');

  // --- Speaking: the page voice (window.SIAvatar) when present, else -----
  // --- plain speechSynthesis, exactly as in the other ON builds. ---------
  var fallbackQueue = [];
  var fallbackDraining = false;
  function fallbackSpeak(text) {
    return new Promise(function (resolve) {
      if (!window.speechSynthesis) { resolve(); return; }
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.onend = resolve;
      utterance.onerror = resolve;
      window.speechSynthesis.speak(utterance);
    });
  }
  async function drainFallbackQueue() {
    if (fallbackDraining) return;
    fallbackDraining = true;
    while (fallbackQueue.length > 0) {
      await fallbackSpeak(fallbackQueue.shift());
    }
    fallbackDraining = false;
  }
  function say(text) {
    if (window.SIAvatar && typeof window.SIAvatar.speak === 'function') {
      window.SIAvatar.speak(text);
    } else {
      fallbackQueue.push(text);
      drainFallbackQueue();
    }
  }
  function stopSpeaking() {
    if (window.SIAvatar && typeof window.SIAvatar.cancel === 'function') {
      window.SIAvatar.cancel();
    }
    fallbackQueue.length = 0;
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
  }
  function isSpeaking() {
    if (window.SIAvatar && typeof window.SIAvatar.isSpeaking === 'function') {
      return window.SIAvatar.isSpeaking();
    }
    return fallbackDraining;
  }

  // --- Conversation with the live brain (Worker /api/chat, streamed) -----
  async function sendChat(message) {
    stopSpeaking();
    streaming = true;
    streamController = new AbortController();
    var answered = '';
    try {
      var res = await fetch(CHAT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message, sessionId: sessionId, page: '/si-designs/' }),
        signal: streamController.signal
      });
      if (!res.ok || !res.body) throw new Error('chat request failed: ' + res.status);
      var headerSession = res.headers.get('X-Session-Id');
      if (headerSession) sessionId = headerSession;

      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      for (;;) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        var lines = buffer.split('\n');
        buffer = lines.pop();
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i];
          if (!line.trim()) continue;
          var event;
          try { event = JSON.parse(line); } catch (e) { continue; }
          if (event.type === 'meta' && event.sessionId) sessionId = event.sessionId;
          if (event.type === 'sentence' && event.text) {
            answered += (answered ? ' ' : '') + event.text;
            say(event.text);
          }
        }
      }
      if (!answered) say(BRAIN_DOWN_LINE);
    } catch (err) {
      if (err && err.name === 'AbortError') return; // barged in — silence is correct
      say(BRAIN_DOWN_LINE);
    } finally {
      streaming = false;
      streamController = null;
    }
  }

  // --- Listening (continuous, hands-free after entry, as in ON builds) ---
  function startListening() {
    var RecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!RecognitionCtor) return; // voice input unsupported — the tap-to-hear spiel still works
    recognition = new RecognitionCtor();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = function (event) {
      var result = event.results[event.results.length - 1];
      if (!result || !result.isFinal) return;
      var transcript = result[0].transcript.trim();
      if (!transcript) return;
      if (isSpeaking() || streaming) {
        if (streamController) streamController.abort();
        stopSpeaking();
      }
      sendChat(transcript);
    };
    recognition.onend = function () {
      if (entered) { try { recognition.start(); } catch (e) { /* already running */ } }
    };
    recognition.onerror = function () { /* onend restart handles recovery */ };
    try { recognition.start(); } catch (e) { /* already running */ }
  }

  // --- Entry: one tap anywhere --------------------------------------------
  async function enter() {
    entered = true;
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try { await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { /* visitor declined */ }
    }
    say(GREETING);
    for (var i = 0; i < SPIEL.length; i++) say(SPIEL[i]);
    startListening();
  }

  document.body.addEventListener('click', function () {
    if (!entered) { enter(); return; }
    if (isSpeaking() || streaming) {  // barge-in
      if (streamController) streamController.abort();
      stopSpeaking();
    }
  });
})();
