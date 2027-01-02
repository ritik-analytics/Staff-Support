import { useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import type { Lang } from '../../types';

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function VoiceInputButton({
  lang,
  onTranscript,
}: {
  lang: Lang;
  onTranscript: (text: string) => void;
}) {
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const toggle = () => {
    setNotice('');
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setNotice(
        lang === 'hi'
          ? 'इस डिवाइस में वॉइस टाइपिंग उपलब्ध नहीं है।'
          : 'Voice typing not supported on this device.'
      );
      window.setTimeout(() => setNotice(''), 2800);
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) onTranscript(transcript);
      };
      rec.onerror = () => {
        setListening(false);
        setNotice(
          lang === 'hi' ? 'माइक अनुमति जांचें।' : 'Check microphone permission.'
        );
        window.setTimeout(() => setNotice(''), 2500);
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
          listening
            ? 'bg-red-600 text-white border-red-600 animate-pulse'
            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
        }`}
      >
        {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-amber-600" />}
        <span>
          {listening
            ? lang === 'hi' ? 'सुन रहा हूँ...' : 'Listening...'
            : lang === 'hi' ? 'बोल कर लिखें' : 'Speak'}
        </span>
      </button>
      {notice ? <span className="text-[11px] text-amber-800">{notice}</span> : null}
    </div>
  );
}
