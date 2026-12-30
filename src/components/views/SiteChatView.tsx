import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, RefreshCw, Send, Shield, Users } from 'lucide-react';
import {
  loadSiteChatMessages,
  postSiteChatMessage,
  syncSiteChatFromCloud,
  type ChatRole,
  type ChatTag,
  type SiteChatMessage,
} from '../../lib/siteChatStore';
import type { Lang } from '../../types';
import { SectionHeader } from '../ui/Primitives';
import { VoiceInputButton } from '../ui/VoiceInputButton';

const TAG_META: Record<ChatTag, { en: string; hi: string; cls: string }> = {
  general: { en: 'General', hi: 'सामान्य', cls: 'bg-slate-100 text-slate-700' },
  shift: { en: 'Shift', hi: 'शिफ्ट', cls: 'bg-sky-50 text-sky-800 border border-sky-200' },
  safety: { en: 'Safety', hi: 'सुरक्षा', cls: 'bg-amber-50 text-amber-800 border border-amber-200' },
  payroll: { en: 'Payroll', hi: 'वेतन', cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200' },
  urgent: { en: 'Urgent', hi: 'तुरंत', cls: 'bg-red-50 text-red-700 border border-red-200' },
};

const QUICK_REPLIES: Record<ChatRole, Array<{ en: string; hi: string; tag: ChatTag }>> = {
  worker: [
    { en: 'On my way to site', hi: 'मैं साइट पर आ रहा हूँ', tag: 'shift' },
    { en: 'Gate entry confirmation needed', hi: 'गेट एंट्री पुष्टि चाहिए', tag: 'shift' },
    { en: 'Safety gear needed at site', hi: 'साइट पर सेफ्टी किट चाहिए', tag: 'safety' },
    { en: 'Need OT hours confirmation', hi: 'OT घंटे की पुष्टि करें', tag: 'payroll' },
  ],
  supervisor: [
    { en: 'Morning roll-call starts at 8:00 AM', hi: 'सुबह की हाजिरी 8:00 बजे शुरू होगी', tag: 'shift' },
    { en: 'Please wear helmet & safety shoes', hi: 'कृपया हेलमेट व सेफ्टी शूज पहनें', tag: 'safety' },
    { en: 'OT shift extended by 2 hours today', hi: 'आज OT शिफ्ट 2 घंटे बढ़ाई गई है', tag: 'shift' },
    { en: 'All attendance punched for today', hi: 'आज की सभी हाजिरी पंच हो चुकी है', tag: 'general' },
  ],
  admin: [
    { en: 'Salary slips published for this month', hi: 'इस महीने की सैलरी स्लिप जारी हो गई है', tag: 'payroll' },
    { en: 'Safety inspection scheduled today', hi: 'आज सुरक्षा निरीक्षण तय है', tag: 'safety' },
    { en: 'Please clear pending SLA requests', hi: 'कृपया लंबित SLA अनुरोध पूरा करें', tag: 'urgent' },
    { en: 'Site briefing at 9:00 AM tomorrow', hi: 'कल सुबह 9:00 बजे साइट ब्रीफिंग है', tag: 'shift' },
  ],
};

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function SiteChatView({
  lang,
  siteId,
  siteName,
  senderName,
  senderRole,
  availableSites,
  onSelectSite,
}: {
  lang: Lang;
  siteId: string;
  siteName: string;
  senderName: string;
  senderRole: ChatRole;
  availableSites?: Array<{ id: string; name: string }>;
  onSelectSite?: (siteId: string) => void;
}) {
  const activeSite = siteId && siteId !== 'all' ? siteId : 'site_sector18_plant';
  const [messages, setMessages] = useState<SiteChatMessage[]>(() => loadSiteChatMessages(activeSite));
  const [text, setText] = useState('');
  const [tag, setTag] = useState<ChatTag>('general');
  const [syncNote, setSyncNote] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages(loadSiteChatMessages(activeSite));
    let alive = true;
    void syncSiteChatFromCloud(activeSite).then((items) => {
      if (alive) setMessages(items);
    });
    return () => {
      alive = false;
    };
  }, [activeSite]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const items = await syncSiteChatFromCloud(activeSite);
      setMessages(items);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSend = async (e?: FormEvent, overrideText?: string, overrideTag?: ChatTag) => {
    e?.preventDefault();
    const body = (overrideText ?? text).trim();
    if (!body) return;
    const chosenTag = overrideTag ?? tag;
    const { messages: next, synced } = await postSiteChatMessage(activeSite, {
      senderName,
      senderRole,
      tag: chosenTag,
      text: body,
    });
    setMessages(next);
    if (!overrideText) setText('');
    setSyncNote(
      synced
        ? ''
        : lang === 'hi'
          ? 'लोकल में सेव हुआ — cloud rules deploy के बाद सभी फोन पर लाइव दिखेगा'
          : 'Saved locally — live cross-device sync activates after Firestore rules deploy'
    );
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title={lang === 'hi' ? 'लाइव साइट चैट व हेल्पडेस्क' : 'Live Site Chat & Helpdesk'}
        subtitle={
          lang === 'hi'
            ? `${siteName || activeSite} · लेबर, सुपरवाइजर व एडमिन संवाद चैनल`
            : `${siteName || activeSite} · Workers, Supervisors & Admin channel`
        }
        action={
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {availableSites && onSelectSite && availableSites.length > 0 ? (
              <select
                value={activeSite}
                onChange={(e) => onSelectSite(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
              >
                {availableSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : null}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{lang === 'hi' ? 'रिफ्रेश' : 'Refresh'}</span>
            </button>
          </div>
        }
      />

      {/* Chat Thread */}
      <div className="bg-white border border-slate-200/90 rounded-2xl flex flex-col h-[60vh] min-h-[400px] max-h-[620px] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
            <Users className="w-4 h-4 text-amber-600" />
            <span>{siteName || activeSite}</span>
          </span>
          <span className="font-mono text-slate-500 tabular-nums">
            {messages.length} {lang === 'hi' ? 'संदेश' : 'messages'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 gap-2 px-4">
              <MessageCircle className="w-8 h-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">
                {lang === 'hi'
                  ? 'साइट संवाद अभी खाली है — पहला संदेश भेजें!'
                  : 'No messages yet in this site channel — say hello!'}
              </p>
              <p className="text-xs text-slate-400">
                {lang === 'hi'
                  ? 'शिफ्ट, सुरक्षा, गेट एंट्री या वेतन के लिए नीचे त्वरित संदेश चुनें।'
                  : 'Use quick replies below or type/speak a message.'}
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.senderName === senderName && m.senderRole === senderRole;
              const tm = TAG_META[m.tag] || TAG_META.general;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 border ${
                      mine
                        ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                        : 'bg-slate-50 text-slate-900 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        className={`text-[10px] font-bold inline-flex items-center gap-1 ${
                          mine ? 'text-amber-300' : 'text-slate-600'
                        }`}
                      >
                        {m.senderRole === 'admin' ? <Shield className="w-3 h-3" /> : null}
                        {m.senderName} ({m.senderRole.toUpperCase()})
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                          mine ? 'bg-white/15 text-white' : tm.cls
                        }`}
                      >
                        {lang === 'hi' ? tm.hi : tm.en}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{m.text}</p>
                    <p
                      className={`text-[10px] mt-1 font-mono text-right ${
                        mine ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {formatTime(m.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick Replies */}
        <div className="px-3 py-2 border-t border-slate-100 bg-slate-50/70 flex gap-1.5 overflow-x-auto">
          {QUICK_REPLIES[senderRole].map((qr) => (
            <button
              key={qr.en}
              type="button"
              onClick={() => void handleSend(undefined, lang === 'hi' ? qr.hi : qr.en, qr.tag)}
              className="min-h-[32px] px-3 rounded-full bg-white border border-slate-200 hover:border-amber-400 text-[11px] font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'hi' ? qr.hi : qr.en}
            </button>
          ))}
        </div>

        {/* Composer */}
        <form onSubmit={(e) => void handleSend(e)} className="p-3 border-t border-slate-200 bg-white space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['general', 'shift', 'safety', 'payroll', 'urgent'] as ChatTag[]).map((tk) => (
              <button
                key={tk}
                type="button"
                onClick={() => setTag(tk)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border cursor-pointer shrink-0 ${
                  tag === tk
                    ? 'bg-[#0F1B2D] text-white border-[#0F1B2D]'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {lang === 'hi' ? TAG_META[tk].hi : TAG_META[tk].en}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'संदेश लिखें या माइक दबाकर बोलें...'
                  : 'Type a message or tap mic to speak...'
              }
              className="flex-1 h-11 rounded-xl border border-slate-300 px-3.5 text-sm focus:outline-none focus:border-[#0F1B2D]"
            />
            <VoiceInputButton
              lang={lang}
              onTranscript={(spoken) => setText((prev) => (prev ? `${prev} ${spoken}` : spoken))}
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-[#0F1B2D] hover:bg-[#1B2D47] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">{lang === 'hi' ? 'भेजें' : 'Send'}</span>
            </button>
          </div>
          {syncNote ? <p className="text-[11px] text-amber-700">{syncNote}</p> : null}
        </form>
      </div>
    </div>
  );
}
