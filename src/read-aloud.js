// VP-22 (step 11): reads visible text with a voice that lives on the device. The text never leaves the device and nothing is recorded.
import {useEffect, useState} from 'react';

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

/** A device voice for the language, or null. A voice from a server (`localService` false) is never used. */
export function deviceVoice(voices, lang) {
  const fit = (voices || []).filter(v => v.localService === true && String(v.lang).toLowerCase().startsWith(lang));
  return fit.find(v => /eg|us/i.test(v.lang)) || fit[0] || null;
}

export function stopReading() { synth()?.cancel(); }

export function readAloud(text, lang) {
  const s = synth(), voice = s && deviceVoice(s.getVoices(), lang);
  if (!voice || !text) return false;
  s.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice; u.lang = voice.lang; u.rate = 0.9;
  s.speak(u);
  return true;
}

/** True when this device has its own voice for the language. Voices can arrive late, so the list is read again when it changes. */
export function useDeviceVoice(lang) {
  const [has, setHas] = useState(false);
  useEffect(() => {
    const s = synth();
    if (!s) return undefined;
    const read = () => setHas(!!deviceVoice(s.getVoices(), lang));
    read();
    s.addEventListener?.('voiceschanged', read);
    return () => { s.removeEventListener?.('voiceschanged', read); s.cancel(); };
  }, [lang]);
  return has;
}

// The parent may switch reading on for a child. Voices belong to a device, so the choice is kept on the device too.
const key = learnerId => 'usam-read-aloud:' + learnerId;
export function autoRead(learnerId) { try { return !!learnerId && localStorage.getItem(key(learnerId)) === '1'; } catch { return false; } }
export function setAutoRead(learnerId, on) { try { if (on) localStorage.setItem(key(learnerId), '1'); else localStorage.removeItem(key(learnerId)); } catch { /* private window: nothing is kept */ } }
