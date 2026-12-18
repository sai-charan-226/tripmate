import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X, Minimize2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTripContext } from '../context/TripContext.tsx';
import { sendChatMessage } from '../services/api.ts';

interface LocalMessage {
  id: string;
  role: 'user' | 'assistant';
  message: string;
  timestamp: string;
}

const QUICK_PROMPTS = [
  'Suggest ways to cut ₹4,000 from a 5-day Goa trip',
  'Best time to visit Kerala backwaters?',
  'What should I pack for Manali in winter?',
];

export function TravelChatbot() {
  const { activeTrip, setActiveTrip, registerTrip, chatOpen, setChatOpen } = useTripContext();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [standaloneMessages, setStandaloneMessages] = useState<LocalMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      message:
        'Hello! I am your TripMate AI travel companion. Ask me about destinations, INR budget tips, packing checklists, or refinements for any trip you plan.',
      timestamp: new Date().toISOString(),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const displayedMessages: LocalMessage[] = activeTrip
    ? activeTrip.conversations
    : standaloneMessages;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [displayedMessages.length, chatOpen]);

  const handleSend = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || sending) return;

    setInput('');
    setSending(true);

    const optimisticUser: LocalMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      message: trimmed,
      timestamp: new Date().toISOString(),
    };

    if (activeTrip) {
      setActiveTrip({
        ...activeTrip,
        conversations: [...activeTrip.conversations, optimisticUser],
      });
    } else {
      setStandaloneMessages((prev) => [...prev, optimisticUser]);
    }

    try {
      const response = await sendChatMessage({
        threadId: activeTrip?.threadId ?? null,
        message: trimmed,
        history: activeTrip
          ? undefined
          : standaloneMessages.map((m) => ({
              role: m.role,
              message: m.message,
            })),
      });

      if (activeTrip && response.conversations) {
        registerTrip({
          ...activeTrip,
          conversations: response.conversations,
        });
      } else {
        setStandaloneMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            message: response.reply,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    } catch {
      const errMsg: LocalMessage = {
        id: `err_${Date.now()}`,
        role: 'assistant',
        message:
          'Unable to reach the assistant right now. Please try again in a moment.',
        timestamp: new Date().toISOString(),
      };
      if (activeTrip) {
        setActiveTrip({
          ...activeTrip,
          conversations: [...activeTrip.conversations, optimisticUser, errMsg],
        });
      } else {
        setStandaloneMessages((prev) => [...prev, errMsg]);
      }
    } finally {
      setSending(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSend();
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6">
      <AnimatePresence>
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="mb-3 flex h-[480px] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-blue-950/15"
            role="dialog"
            aria-label="TripMate AI Travel Assistant"
          >
            {/* Header */}
            <div className="flex items-center justify-between bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-3 text-white">
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-semibold">
                  TripMate AI Assistant
                </h2>
                <p className="truncate text-xs text-blue-100">
                  {activeTrip
                    ? `Context: ${activeTrip.request.startingLocation} → ${activeTrip.request.destination}`
                    : 'General travel & budget companion'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="Minimize chat"
                className="rounded-lg p-1.5 text-white/85 hover:bg-white/15 hover:text-white"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4"
            >
              {displayedMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-800 shadow-xs'
                    }`}
                  >
                    {msg.message}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500">
                    Thinking through your travel details...
                  </div>
                </div>
              )}
            </div>

            {/* Quick suggestions */}
            {!activeTrip && displayedMessages.length <= 2 && (
              <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3 py-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSend(q)}
                    className="shrink-0 whitespace-nowrap rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <form
              onSubmit={onSubmit}
              className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about itinerary, hotels, or ₹ budget..."
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-white transition-opacity disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Launcher button */}
      <button
        type="button"
        onClick={() => setChatOpen(!chatOpen)}
        aria-label={chatOpen ? 'Close TripMate chatbot' : 'Open TripMate chatbot'}
        className="ml-auto flex h-12 items-center gap-2.5 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 px-5 text-sm font-medium text-white shadow-lg shadow-blue-600/25 transition-transform hover:scale-[1.02] active:scale-[0.98]"
      >
        {chatOpen ? (
          <>
            <X className="h-4 w-4" />
            <span>Close Chat</span>
          </>
        ) : (
          <>
            <MessageSquare className="h-4 w-4" />
            <span>Ask TripMate AI</span>
          </>
        )}
      </button>
    </div>
  );
}
