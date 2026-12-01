import React, { useState, useRef, useEffect, useCallback } from 'react';
import { getReceptionistStream } from '../services/geminiService';
import { detectLiveIntent, fetchWeather, fetchNews, formatLiveContext } from '../services/liveData';
import { loadHistory, saveHistory, loadFacts, saveFact, clearMemory, factsContext } from '../services/memory';
import { ChatMessage, UserFact } from '../types';

const DEFAULT_GREETING: ChatMessage = {
  role: 'model',
  parts: [{ text: "OmniFlow Concierge initialized. Ready to automate your service empire. I remember our chats on this device — tell me something with \"remember that...\" and I will keep it." }]
};

// Browser speech recognition (Chrome/Edge) for voice input. Safari and
// Firefox do not expose it — the mic button hides itself there instead of
// pretending to listen.
type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const AiReceptionist: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = loadHistory();
    return saved && saved.length > 0 ? saved : [DEFAULT_GREETING];
  });
  const [facts, setFacts] = useState<UserFact[]>(() => loadFacts());
  const [currentResponse, setCurrentResponse] = useState('');
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [liveNote, setLiveNote] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);

  const scrollToBottom = useCallback(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (isOpen) scrollToBottom();
  }, [messages, currentResponse, isOpen, scrollToBottom]);

  // Remember the conversation across sessions, on this device only.
  useEffect(() => {
    saveHistory(messages);
  }, [messages]);

  const pushModelMessage = useCallback((text: string) => {
    setMessages(prev => [...prev, { role: 'model', parts: [{ text }] }]);
  }, []);

  const handleClearMemory = useCallback(() => {
    clearMemory();
    setFacts([]);
    setMessages([DEFAULT_GREETING]);
    setLiveNote('');
  }, []);

  const handleMic = useCallback(() => {
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      pushModelMessage("Voice input is not available in this browser — type your message instead. Chrome and Edge support voice input here.");
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }
    try {
      const recognition = new Ctor();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.onresult = (event: any) => {
        const heard = event.results?.[0]?.[0]?.transcript as string | undefined;
        if (heard) setInput(heard);
      };
      recognition.onerror = () => {
        setIsListening(false);
        pushModelMessage("I could not hear that — the microphone did not pick anything up. Try again or type it.");
      };
      recognition.onend = () => setIsListening(false);
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      pushModelMessage("Voice input failed to start in this browser — type your message instead.");
    }
  }, [isListening, pushModelMessage]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userText = input;
    setInput('');
    setLiveNote('');

    const shownHistory: ChatMessage[] = [...messages, { role: 'user', parts: [{ text: userText }] }];
    setMessages(shownHistory);

    // "remember that ..." — stored on this device, answered locally, no API call.
    const rememberMatch = userText.match(/^remember\s+(?:that\s+|my\s+|this\s+)?(.+)$/i);
    if (rememberMatch && rememberMatch[1].trim().length > 1) {
      const updated = saveFact(rememberMatch[1].trim());
      setFacts(updated);
      pushModelMessage(`Got it — I'll remember that: "${rememberMatch[1].trim()}" Say "forget everything" any time to wipe what I remember.`);
      return;
    }

    // "what do you remember about me" — answered from local memory only.
    if (/what do you remember/i.test(userText)) {
      if (facts.length === 0) {
        pushModelMessage("I don't have anything remembered about you yet on this device. Tell me something with \"remember that...\" and I'll keep it.");
      } else {
        pushModelMessage(`Here is what you asked me to remember:\n${facts.map(f => `- ${f.text}`).join('\n')}`);
      }
      return;
    }

    // "forget everything" — wipe local memory, no API call.
    if (/forget (everything|all|what you remember)/i.test(userText)) {
      handleClearMemory();
      return;
    }

    setIsLoading(true);
    setCurrentResponse('');

    try {
      // Live weather / news: fetch from keyless sources first, hand the
      // fetched data (with its fetch time) to the model as context.
      // A failed fetch is reported honestly — never invented.
      let liveContext = factsContext(facts);
      const intent = detectLiveIntent(userText);
      if (intent) {
        if (intent.kind === 'weather') {
          const weather = await fetchWeather(intent.place);
          liveContext += formatLiveContext(intent, weather, null);
          setLiveNote(weather
            ? `Live weather for ${weather.place} — fetched ${new Date(weather.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
            : 'Live weather fetch failed — I will say so rather than guess.');
        } else {
          const news = await fetchNews();
          liveContext += formatLiveContext(intent, null, news);
          setLiveNote(news
            ? `Live headlines — fetched ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
            : 'Live headlines fetch failed — I will say so rather than guess.');
        }
      }

      // Manage context window: only keep last 10 messages for speed and token efficiency
      const recentHistory = shownHistory.slice(-10);
      const stream = await getReceptionistStream(recentHistory, liveContext);
      let fullText = '';

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          fullText += text;
          setCurrentResponse(fullText);
        }
      }

      setMessages(prev => [...prev, { role: 'model', parts: [{ text: fullText }] }]);
      setCurrentResponse('');
    } catch (error) {
      console.error("Receptionist Stream Error:", error);
      setMessages(prev => [...prev, { role: 'model', parts: [{ text: "Communication node failed. System retry initiated." }] }]);
    } finally {
      setIsLoading(false);
    }
  };

  const micSupported = getSpeechRecognition() !== null;

  return (
    <div className="fixed bottom-8 right-8 z-[60]">
      {isOpen ? (
        <div className="bg-[#0b1120] w-[380px] md:w-[420px] h-[650px] rounded-[32px] shadow-[0_30px_100px_rgba(0,0,0,0.8)] border border-white/10 flex flex-col overflow-hidden animate-in slide-in-from-bottom-12 zoom-in-95 duration-500">
          <div className="p-8 bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 text-white flex justify-between items-center relative overflow-hidden">
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-20"></div>
            <div className="flex items-center space-x-5 relative z-10">
              <div className="w-14 h-14 bg-white/10 rounded-2xl backdrop-blur-xl flex items-center justify-center border border-white/20 shadow-inner">
                <i className="fas fa-robot text-2xl animate-pulse"></i>
              </div>
              <div>
                <h4 className="font-black text-lg tracking-tight">Concierge AI</h4>
                <div className="flex items-center space-x-2">
                  <div className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </div>
                  <span className="text-[10px] font-black text-white/50 uppercase tracking-[0.2em]">Operational</span>
                </div>
                <div className="text-[10px] text-white/60 mt-1">
                  Memory on{facts.length > 0 ? ` · remembers ${facts.length} thing${facts.length === 1 ? '' : 's'} about you` : ' · nothing remembered yet'}
                </div>
              </div>
            </div>
            <div className="flex flex-col space-y-2 relative z-10">
              <button onClick={() => setIsOpen(false)} title="Minimize" className="bg-black/20 hover:bg-black/40 p-3 rounded-2xl transition-all border border-white/10">
                <i className="fas fa-chevron-down"></i>
              </button>
              <button onClick={handleClearMemory} title="Clear memory — forget this chat and everything remembered" className="bg-black/20 hover:bg-red-500/60 p-3 rounded-2xl transition-all border border-white/10">
                <i className="fas fa-trash"></i>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-8 space-y-8 bg-slate-900/20 custom-scrollbar">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] p-5 rounded-[24px] text-sm leading-relaxed shadow-sm whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-indigo-600 text-white rounded-br-none'
                    : 'bg-white/5 border border-white/10 text-slate-300 rounded-bl-none backdrop-blur-sm'
                }`}>
                  {m.parts[0].text}
                </div>
              </div>
            ))}
            {currentResponse && (
              <div className="flex justify-start">
                <div className="max-w-[85%] p-5 rounded-[24px] text-sm leading-relaxed bg-white/5 border border-white/10 text-slate-300 rounded-bl-none backdrop-blur-sm whitespace-pre-line">
                  {currentResponse}
                  <span className="inline-block w-2 h-4 bg-indigo-500 animate-pulse ml-2 align-middle"></span>
                </div>
              </div>
            )}
            {liveNote && (
              <div className="flex justify-start">
                <div className="text-[11px] text-indigo-300/80 italic px-2">{liveNote}</div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-6 bg-black/40 border-t border-white/5 flex space-x-4">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Query the automation system..."
              className="flex-1 bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
            />
            {micSupported && (
              <button
                onClick={handleMic}
                title={isListening ? 'Stop listening' : 'Speak your message'}
                className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all shrink-0 ${isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'}`}
              >
                <i className={`fas ${isListening ? 'fa-stop' : 'fa-microphone'}`}></i>
              </button>
            )}
            <button
              onClick={handleSend}
              disabled={isLoading || !input.trim()}
              className="bg-indigo-600 text-white w-14 h-14 rounded-2xl flex items-center justify-center hover:bg-indigo-500 disabled:opacity-20 transition-all shadow-xl shadow-indigo-600/20 shrink-0"
            >
              <i className="fas fa-paper-plane"></i>
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          className="group relative w-24 h-24 flex items-center justify-center transition-all duration-500 hover:scale-110"
        >
          <div className="absolute inset-0 bg-indigo-600 rounded-[32px] rotate-12 group-hover:rotate-45 transition-transform duration-500 shadow-[0_20px_60px_rgba(79,70,229,0.4)]"></div>
          <div className="relative z-10 text-white text-3xl">
            <i className="fas fa-headset"></i>
          </div>
          <div className="absolute -top-1 -right-1 w-6 h-6 bg-emerald-500 border-4 border-[#0f172a] rounded-full z-20"></div>
        </button>
      )}
    </div>
  );
};

export default AiReceptionist;
