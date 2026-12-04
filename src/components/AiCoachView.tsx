import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  BrainCircuit,
  Loader2,
  RotateCcw,
  Send,
  User as UserIcon,
} from 'lucide-react';
import type { ChatMessage, Division } from '../types/standup';
import { workspaceApi } from '../services/workspaceApi';

interface AiCoachViewProps {
  division: Division;
}

const PERSONAS = [
  {
    id: 'scrum-coach',
    label: 'Agile Scrum Coach',
    desc: 'Sharpen daily updates, structure 15-minute standups, and unblock handoffs.',
  },
  {
    id: 'velocity-analyst',
    label: 'Velocity & Risk Analyst',
    desc: 'Diagnose sprint bottlenecks, carry-over drift, and delivery risks.',
  },
  {
    id: 'interviewer',
    label: 'Async Standup Interviewer',
    desc: 'Conducts a guided text standup interview and formats your 3-part check-in.',
  },
] as const;

const MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Balanced)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Fast)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Complex)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Deep Reasoning)' },
] as const;

const QUICK_PROMPTS = [
  'Summarize today’s active blockers and who can unblock them.',
  'Draft a concise 15-minute standup agenda for our team.',
  'Interview me for today’s standup—ask one question at a time.',
  'Analyze our overdue tasks and recommend priority trade-offs.',
];

export const AiCoachView: React.FC<AiCoachViewProps> = ({ division }) => {
  const [rolePersona, setRolePersona] = useState<string>('scrum-coach');
  const [model, setModel] = useState<string>('gemini-4-hydrogen');
  const [highThinking, setHighThinking] = useState<boolean>(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome-1',
      role: 'model',
      text: `Hello! I'm your StandBoard AI Assistant for ${division.name}. Ask me to diagnose blockers, prepare a manager velocity recap, run a text standup interview, or toggle High Thinking mode for deep sprint reasoning.`,
      model: 'gemini-4-hydrogen',
      timestamp: 'Ready',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, sending]);

  const sendMessageText = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    setError(null);

    try {
      const historyPayload = messages
        .filter((m) => m.id !== 'welcome-1')
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await workspaceApi.sendChat({
        history: historyPayload,
        message: trimmed,
        rolePersona,
        model: highThinking ? 'gemini-4-carbon' : model,
        highThinking,
        divisionId: division.id,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: res.reply,
          model: res.model,
          thinkingUsed: res.thinkingUsed,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reach Gemini assistant.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessageText(input);
  };

  const handleReset = () => {
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'model',
        text: `Started a fresh thread for ${division.name}. How can I help with today's standup or sprint velocity?`,
        model: highThinking ? 'gemini-4-carbon' : model,
        timestamp: 'Ready',
      },
    ]);
    setError(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs font-medium text-[#6B7973]">
            Standup AI Assistant · {division.name}
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#17211D] sm:text-3xl">
            AI Assistant
          </h1>
          <p className="mt-1 text-sm text-[#5D6B65]">
            Multi-turn Gemini standup coach grounded in your team&apos;s live check-ins, blockers, and tasks.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCDAD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#37433E] hover:bg-[#F3F2EC] whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          New Thread
        </button>
      </div>

      {/* Controls Bar: Role Persona + Model + High Thinking Toggle */}
      <section className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E6E4DD] bg-white p-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <label
            htmlFor="chat-persona-select"
            className="block text-[11px] font-semibold text-[#6B7973]"
          >
            Assistant Role
          </label>
          <select
            id="chat-persona-select"
            value={rolePersona}
            onChange={(e) => setRolePersona(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#DCDAD2] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold text-[#17211D] focus:border-[#0B6B53] focus:outline-none"
          >
            {PERSONAS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-4">
          <label
            htmlFor="chat-model-select"
            className="block text-[11px] font-semibold text-[#6B7973]"
          >
            Gemini Model
          </label>
          <select
            id="chat-model-select"
            value={highThinking ? 'gemini-4-carbon' : model}
            disabled={highThinking}
            onChange={(e) => setModel(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#DCDAD2] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold text-[#17211D] focus:border-[#0B6B53] focus:outline-none disabled:opacity-70"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end lg:col-span-3">
          <button
            type="button"
            onClick={() => setHighThinking((v) => !v)}
            aria-pressed={highThinking}
            className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              highThinking
                ? 'border-[#0B6B53] bg-[#EAF7F2] text-[#0B6B53]'
                : 'border-[#DCDAD2] bg-white text-[#52605A] hover:bg-[#F6F5F0]'
            }`}
          >
            <BrainCircuit className="h-4 w-4" />
            High Thinking: {highThinking ? 'ON' : 'OFF'}
          </button>
        </div>
      </section>

      {/* Main Scrollable Chat Workspace */}
      <section className="flex flex-col rounded-2xl border border-[#E6E4DD] bg-white">
        {/* Quick Prompts */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#F0EFEA] px-5 py-3">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void sendMessageText(q)}
              disabled={sending}
              className="rounded-xl border border-[#E4E2DA] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#37433E] transition-colors hover:border-[#0B6B53]/40 hover:bg-[#EAF7F2] hover:text-[#0B6B53] disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Thread */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-4 overflow-y-auto p-5 h-[430px]"
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${
                  isUser ? 'flex-row-reverse' : ''
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    isUser
                      ? 'bg-[#17211D] text-white'
                      : 'bg-[#EAF7F2] text-[#0B6B53]'
                  }`}
                >
                  {isUser ? (
                    <UserIcon className="h-4 w-4" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                </div>

                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[#134E3E] text-white'
                      : 'border border-[#ECEAE3] bg-[#FCFBF9] text-[#1F2A26]'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                  <div
                    className={`mt-2 text-[11px] tabular-nums ${
                      isUser ? 'text-emerald-200/80' : 'text-[#7A8782]'
                    }`}
                  >
                    {msg.timestamp}
                    {msg.model ? ` · ${msg.model}` : ''}
                    {msg.thinkingUsed ? ' · High Thinking' : ''}
                  </div>
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF7F2] text-[#0B6B53]">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
              <div className="rounded-2xl border border-[#ECEAE3] bg-[#FAF9F5] px-4 py-3 text-xs font-medium text-[#52605A]">
                {highThinking
                  ? 'Reasoning deeply with Gemini 4 Carbon (High Thinking)...'
                  : 'Generating response...'}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mx-5 mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2.5 border-t border-[#F0EFEA] p-4"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about team velocity, blockers, or start an async standup check-in..."
            aria-label="Message StandBoard AI Assistant"
            className="flex-1 rounded-xl border border-[#DCDAD2] bg-[#FAF9F5] px-4 py-2.5 text-sm text-[#17211D] focus:border-[#0B6B53] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B6B53] px-4 text-xs font-semibold text-white hover:bg-[#085441] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </section>
    </div>
  );
};
