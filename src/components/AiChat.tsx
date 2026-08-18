import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Send, RefreshCw, AlertCircle, User, Bot, Volume2, VolumeX, ShieldAlert } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { UserProfile } from '../types';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  error?: boolean;
}

interface AiChatProps {
  userProfile?: UserProfile | null;
}

export const AiChat: React.FC<AiChatProps> = ({ userProfile }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init-1',
      role: 'assistant',
      content: `Hello ${userProfile?.displayName ? userProfile.displayName : 'Athlete'}! 👋 I am your **Health Club AI Coach** powered by NVIDIA AI.\n\nHow can I support your workout, nutrition, form, or recovery goals today?`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => localStorage.getItem('voiceEnabled') !== 'false');
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    localStorage.setItem('voiceEnabled', String(voiceEnabled));
  }, [voiceEnabled]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const speakText = (text: string) => {
    if (!voiceEnabled || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[\*#_`-]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const handleSend = async (customMessage?: string) => {
    const textToSend = (customMessage || input).trim();
    if (!textToSend || loading) return;

    if (!customMessage) {
      setInput('');
    }

    const userMsgId = `user-${Date.now()}`;
    const userMessage: Message = {
      id: userMsgId,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newHistory = [...messages, userMessage];
    setMessages(newHistory);
    setLoading(true);
    setLastFailedMessage(null);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          userProfile,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to receive AI coach response.');
      }

      const assistantMessage: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMessage]);
      speakText(data.message);
    } catch (err: any) {
      console.error('[AI Chat Client Error]', err);
      setLastFailedMessage(textToSend);

      const errorMsg: Message = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: `⚠️ **Connection Error**: ${err.message || 'Unable to connect to AI Coach. Please check your network and try again.'}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        error: true,
      };

      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    if (lastFailedMessage) {
      // Remove last error message from set
      setMessages((prev) => prev.filter((m) => !m.error));
      handleSend(lastFailedMessage);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const samplePrompts = [
    '💪 Recommend a 30-min HIIT workout for fat loss',
    '🥗 What should I eat pre-workout for maximum energy?',
    '🧘 Best stretches to relieve lower back tightness after squats',
    '📊 How can I safely progressive overload on bench press?',
  ];

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] max-w-4xl mx-auto rounded-3xl bg-card border border-white/10 shadow-2xl overflow-hidden my-2">
      {/* Header */}
      <div className="px-6 py-4 bg-card-light/60 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-brand/20 border border-brand/30 flex items-center justify-center text-brand">
            <Sparkles size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold font-serif text-lg text-text">AI Body & Fitness Coach</h2>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/20">
                NVIDIA AI
              </span>
            </div>
            <p className="text-xs text-text-dim">Smart Workout, Form & Nutrition Advice</p>
          </div>
        </div>

        <button
          onClick={() => setVoiceEnabled(!voiceEnabled)}
          className={`p-2.5 rounded-xl border transition-all ${
            voiceEnabled
              ? 'bg-brand/10 border-brand/30 text-brand'
              : 'bg-card border-white/10 text-text-muted hover:text-text'
          }`}
          title={voiceEnabled ? 'Voice Responses On' : 'Voice Responses Off'}
        >
          {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
      </div>

      {/* Safety Notice */}
      <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 text-xs text-amber-300 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert size={14} className="shrink-0 text-amber-400" />
          <span>AI Coach provides general fitness advice. For medical emergencies or acute injuries, consult a doctor immediately.</span>
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'assistant' && (
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 mt-1 ${
                msg.error ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-brand/20 text-brand border border-brand/30'
              }`}>
                <Bot size={18} />
              </div>
            )}

            <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-md ${
              msg.role === 'user'
                ? 'bg-brand text-black font-medium rounded-tr-none'
                : msg.error
                ? 'bg-red-500/10 border border-red-500/20 text-red-200 rounded-tl-none'
                : 'bg-card-light border border-white/5 text-text rounded-tl-none'
            }`}>
              {msg.role === 'user' ? (
                <p className="whitespace-pre-wrap">{msg.content}</p>
              ) : (
                <div className="prose prose-invert prose-sm max-w-none leading-relaxed">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>
              )}
              <span className={`text-[10px] block mt-1 text-right opacity-60 ${msg.role === 'user' ? 'text-black/60' : 'text-text-muted'}`}>
                {msg.timestamp}
              </span>
            </div>

            {msg.role === 'user' && (
              <div className="w-8 h-8 rounded-xl bg-card-light border border-white/10 flex items-center justify-center text-text shrink-0 mt-1">
                <User size={18} />
              </div>
            )}
          </motion.div>
        ))}

        {/* Loading Indicator */}
        {loading && (
          <div className="flex gap-3 justify-start">
            <div className="w-8 h-8 rounded-xl bg-brand/20 text-brand border border-brand/30 flex items-center justify-center shrink-0">
              <Bot size={18} />
            </div>
            <div className="bg-card-light border border-white/5 rounded-2xl rounded-tl-none px-4 py-3 text-xs text-text-dim flex items-center gap-2">
              <div className="flex gap-1">
                <span className="w-2 h-2 rounded-full bg-brand animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 rounded-full bg-brand animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 rounded-full bg-brand animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
              <span className="font-mono">AI Coach is analyzing...</span>
            </div>
          </div>
        )}

        {/* Retry Button */}
        {lastFailedMessage && !loading && (
          <div className="flex justify-center my-2">
            <button
              onClick={handleRetry}
              className="px-4 py-2 rounded-xl bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-semibold flex items-center gap-2 hover:bg-red-500/30 transition-all shadow-md"
            >
              <RefreshCw size={14} />
              <span>Retry Failed Message</span>
            </button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompts */}
      {messages.length <= 2 && !loading && (
        <div className="px-4 py-2 border-t border-white/5 bg-card-light/30 flex gap-2 overflow-x-auto scrollbar-none">
          {samplePrompts.map((prompt, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(prompt.replace(/^[^\s]+\s/, ''))}
              className="px-3 py-1.5 rounded-xl bg-card border border-white/10 text-xs text-text-dim hover:text-brand hover:border-brand/30 transition-all whitespace-nowrap"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Input Form */}
      <div className="p-4 bg-card-light/80 border-t border-white/10">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex gap-2 items-end"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about exercises, workouts, macros, or recovery..."
            className="flex-1 bg-card border border-white/10 rounded-2xl px-4 py-3 text-sm text-text focus:outline-none focus:border-brand transition-all resize-none max-h-32 placeholder:text-text-muted"
            disabled={loading}
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="w-12 h-12 rounded-2xl bg-brand text-black font-bold flex items-center justify-center shrink-0 hover:bg-brand-dark transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-brand/10"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send size={18} />
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
