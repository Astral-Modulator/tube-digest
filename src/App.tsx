/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Youtube, Loader2, Sparkles, AlertCircle, Copy, Check, ExternalLink, History, Trash2, Moon, Sun, Download, List, AlignLeft, BookOpen, Clock, MessageSquare, Send } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { cn } from './lib/utils';

export interface SummaryData {
  shortSummary: string;
  bulletPoints: string[];
  takeaways: string[];
  detailedSummary: string;
  chapters?: { title: string; summary: string }[];
}

interface SummaryHistory {
  id: string;
  url: string;
  title: string;
  summary: SummaryData;
  timestamp: number;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const TONES = ['Standard', 'ELI5', 'Executive Brief', 'Detailed Notes'] as const;
type Tone = typeof TONES[number];

const TONE_DESCRIPTIONS: Record<Tone, string> = {
  'Standard': 'Balanced, general audience',
  'ELI5': 'Simple, easy to understand',
  'Executive Brief': 'Concise, business-focused',
  'Detailed Notes': 'Comprehensive, in-depth',
};

export default function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'bullets' | 'detailed' | 'chapters' | 'chat'>('overview');
  const [tone, setTone] = useState<Tone>('Standard');

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light';
    }
    return 'light';
  });

  const [history, setHistory] = useState<SummaryHistory[]>(() => {
    const saved = localStorage.getItem('tube-digest-history');
    return saved ? JSON.parse(saved) : [];
  });

  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, chatLoading]);

  const toggleTheme = () => setTheme(prev => prev === 'dark' ? 'light' : 'dark');

  const validateYoutubeUrl = (url: string) => {
    const regex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+$/;
    return regex.test(url);
  };

  const saveToHistory = (url: string, summary: SummaryData) => {
    const newEntry: SummaryHistory = {
      id: Math.random().toString(36).substr(2, 9),
      url,
      title: url.split('v=')[1]?.split('&')[0] || url.split('/').pop() || 'Video',
      summary,
      timestamp: Date.now(),
    };
    const updatedHistory = [newEntry, ...history].slice(0, 10);
    setHistory(updatedHistory);
    localStorage.setItem('tube-digest-history', JSON.stringify(updatedHistory));
  };

  const handleSummarize = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!url) return;

    if (!validateYoutubeUrl(url)) {
      setError('Please enter a valid YouTube URL');
      return;
    }

    setLoading(true);
    setError(null);
    setSummary(null);
    setActiveTab('overview');
    setChatMessages([]);

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, tone })
      });
      
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate summary');
      }

      setSummary(data);
      saveToHistory(url, data);
      
      setTimeout(() => {
        summaryRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);

    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleSendChat = async () => {
    const question = chatInput.trim();
    if (!question || chatLoading) return;

    const newMessages: ChatMessage[] = [...chatMessages, { role: 'user', content: question }];
    setChatMessages(newMessages);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, question, history: chatMessages }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to get answer');
      setChatMessages([...newMessages, { role: 'assistant', content: data.answer }]);
    } catch (err: any) {
      setChatMessages([...newMessages, { role: 'assistant', content: `⚠️ ${err.message || 'Something went wrong.'}` }]);
    } finally {
      setChatLoading(false);
    }
  };

  // Feature 3: Notion-style markdown copy
  const copyToClipboard = () => {
    if (!summary) return;
    const textToCopy = `# Video Summary

## Overview
${summary.shortSummary}

## Key Takeaways
${summary.takeaways.map(t => `- ${t}`).join('\n')}

## Bullet Points
${summary.bulletPoints.map(b => `- ${b}`).join('\n')}

## Detailed Summary
${summary.detailedSummary}`.trim();

    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadSummary = () => {
    if (!summary) return;
    const text = `# Video Summary\n\n## Overview\n${summary.shortSummary}\n\n## Takeaways\n${summary.takeaways.map(t => '- '+t).join('\n')}\n\n## Detailed Summary\n${summary.detailedSummary}`;
    const blob = new Blob([text], { type: 'text/markdown' });
    const urlBlob = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = urlBlob;
    a.download = 'youtube-summary.md';
    a.click();
    URL.revokeObjectURL(urlBlob);
  };

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem('tube-digest-history');
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center py-6 sm:py-12 px-4 sm:px-6 lg:px-8 transition-colors duration-200">
      
      {/* Theme Toggle */}
      <div className="w-full max-w-5xl flex justify-end mb-4">
        <button
          onClick={toggleTheme}
          className="p-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-full text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all shadow-sm"
          title="Toggle Theme"
        >
          {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      {/* Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-10 w-full"
      >
        <div className="flex items-center justify-center mb-5">
          <div className="bg-red-600 p-4 rounded-3xl shadow-lg shadow-red-500/20 dark:shadow-red-500/10">
            <Youtube className="w-10 h-10 text-white" />
          </div>
        </div>
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-zinc-900 dark:text-white mb-4">
          TubeDigest
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto font-medium">
          Get profound, multi-format AI summaries of any YouTube video in seconds. 
        </p>
      </motion.div>

      {/* Main Input Section */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1 }}
        className="w-full max-w-3xl bg-white dark:bg-zinc-900/50 rounded-3xl shadow-xl shadow-zinc-200/50 dark:shadow-black/50 border border-zinc-200/60 dark:border-zinc-800 p-6 sm:p-8 mb-10 backdrop-blur-xl"
      >
        <form onSubmit={handleSummarize} className="space-y-5">
          <div className="relative">
            <input
              type="text"
              placeholder="Paste YouTube video URL here..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className={cn(
                "w-full px-6 py-5 bg-zinc-50 dark:bg-zinc-950/80 border-2 rounded-2xl text-lg text-zinc-900 dark:text-white transition-all outline-none focus:ring-4 focus:ring-red-500/20",
                error ? "border-red-300 dark:border-red-500/50 focus:border-red-500" : "border-zinc-200 dark:border-zinc-800 focus:border-red-500 dark:focus:border-red-500"
              )}
            />
            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
              {url && (
                <button 
                  type="button"
                  onClick={() => setUrl('')}
                  className="p-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors bg-white dark:bg-zinc-900 rounded-lg"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Feature 1: Tone Selector */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest px-1">Summary Tone</p>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTone(t)}
                  title={TONE_DESCRIPTIONS[t]}
                  className={cn(
                    "px-4 py-2 rounded-xl text-sm font-semibold border-2 transition-all",
                    tone === t
                      ? "bg-zinc-900 dark:bg-red-600 text-white border-zinc-900 dark:border-red-600 shadow-md"
                      : "bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-500"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
            <p className="text-xs text-zinc-400 dark:text-zinc-500 px-1">{TONE_DESCRIPTIONS[tone]}</p>
          </div>

          <button
            type="submit"
            disabled={loading || !url}
            className="w-full py-5 bg-zinc-900 dark:bg-red-600 text-white rounded-2xl font-bold text-lg flex items-center justify-center gap-3 hover:bg-zinc-800 dark:hover:bg-red-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg dark:shadow-red-600/20"
          >
            {loading ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin" />
                Processing Transcript &amp; Generating AI Summary...
              </>
            ) : (
              <>
                <Sparkles className="w-6 h-6 text-yellow-400 dark:text-yellow-300" />
                Summarize Video
              </>
            )}
          </button>
        </form>

        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-5 p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl flex items-start gap-3 text-red-700 dark:text-red-400"
            >
              <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
              <p className="text-sm font-medium">{error}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Result Section */}
      <AnimatePresence>
        {summary && (
          <motion.div 
            ref={summaryRef}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-4xl bg-white dark:bg-zinc-900 rounded-3xl shadow-2xl shadow-zinc-200/50 dark:shadow-black/50 border border-zinc-200/60 dark:border-zinc-800 overflow-hidden mb-12"
          >
            {/* Toolbar */}
            <div className="px-4 sm:px-6 py-4 bg-zinc-50 dark:bg-zinc-950/50 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
              
              {/* Tabs */}
              <div className="flex bg-zinc-200/50 dark:bg-zinc-900 p-1 rounded-xl flex-wrap gap-1">
                {[
                  { id: 'overview', icon: Sparkles, label: 'Overview' },
                  { id: 'bullets', icon: List, label: 'Bullet Points' },
                  { id: 'detailed', icon: AlignLeft, label: 'Detailed' },
                  ...(summary.chapters && summary.chapters.length > 0 ? [{ id: 'chapters', icon: Clock, label: 'Chapters' }] : []),
                  { id: 'chat', icon: MessageSquare, label: 'Chat' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                      activeTab === tab.id 
                        ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm" 
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    <tab.icon className="w-4 h-4" />
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                ))}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                <button
                  onClick={downloadSummary}
                  className="p-2 sm:px-4 sm:py-2 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300"
                  title="Download Markdown"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">Download</span>
                </button>
                <button
                  onClick={copyToClipboard}
                  className="p-2 sm:px-4 sm:py-2 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300"
                  title="Copy as Markdown"
                >
                  {copied ? <Check className="w-4 h-4 text-green-600 dark:text-green-400" /> : <Copy className="w-4 h-4" />}
                  <span className="hidden sm:inline">{copied ? 'Copied!' : 'Copy'}</span>
                </button>
                <div className="w-px h-6 bg-zinc-300 dark:bg-zinc-700 mx-1"></div>
                <a 
                  href={url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="p-2 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors text-zinc-500 dark:text-zinc-400"
                  title="Watch on YouTube"
                >
                  <ExternalLink className="w-5 h-5" />
                </a>
              </div>
            </div>

            {/* Content Area */}
            <div className="p-6 sm:p-10 dark:text-zinc-300">
              
              {activeTab === 'overview' && (
                <div className="space-y-8 animate-in fade-in duration-500 slide-in-from-bottom-4">
                  <div>
                    <h3 className="text-xl font-bold dark:text-white mb-3 flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-red-500" />
                      Short Summary
                    </h3>
                    <p className="text-lg leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {summary.shortSummary}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-xl font-bold dark:text-white mb-4 flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-yellow-500" />
                      Key Takeaways
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {summary.takeaways.map((takeaway, idx) => (
                        <div key={idx} className="bg-zinc-50 dark:bg-zinc-950 p-4 rounded-xl border border-zinc-100 dark:border-zinc-800/50 flex items-start gap-3">
                          <div className="bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-400 w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 text-xs font-bold">
                            {idx + 1}
                          </div>
                          <p className="font-medium text-zinc-800 dark:text-zinc-200 text-sm leading-relaxed">{takeaway}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'bullets' && (
                <div className="animate-in fade-in duration-500 slide-in-from-bottom-4">
                   <h3 className="text-xl font-bold dark:text-white mb-4 flex items-center gap-2">
                    <List className="w-5 h-5 text-blue-500" />
                    Bullet Points
                  </h3>
                  <ul className="space-y-3">
                    {summary.bulletPoints.map((point, i) => (
                      <li key={i} className="flex flex-start gap-3">
                        <span className="text-red-500 mt-1">•</span>
                        <span className="text-zinc-700 dark:text-zinc-300">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeTab === 'detailed' && (
                <div className="animate-in fade-in duration-500 slide-in-from-bottom-4">
                  <div className="markdown-body dark:prose-invert">
                    <ReactMarkdown>{summary.detailedSummary}</ReactMarkdown>
                  </div>
                </div>
              )}

              {activeTab === 'chapters' && summary.chapters && (
                <div className="animate-in fade-in duration-500 slide-in-from-bottom-4">
                  <h3 className="text-xl font-bold dark:text-white mb-6 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-indigo-500" />
                    Chapters Breakdown
                  </h3>
                  <div className="space-y-6 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-zinc-200 dark:before:via-zinc-800 before:to-transparent">
                    {summary.chapters.map((chapter, idx) => (
                      <div key={idx} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                         <div className="flex items-center justify-center w-10 h-10 rounded-full border-4 border-white dark:border-zinc-900 bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-400 font-bold text-sm shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 shadow-sm z-10">
                             {idx + 1}
                         </div>
                         <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] bg-zinc-50 dark:bg-zinc-950 p-5 rounded-2xl border border-zinc-100 dark:border-zinc-800 shadow-sm transition-all hover:shadow-md">
                           <h4 className="font-bold text-lg dark:text-white text-zinc-900 mb-2">{chapter.title}</h4>
                           <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">{chapter.summary}</p>
                         </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Feature 2: Chat Tab */}
              {activeTab === 'chat' && (
                <div className="animate-in fade-in duration-500 slide-in-from-bottom-4 flex flex-col h-[520px]">
                  <h3 className="text-xl font-bold dark:text-white mb-4 flex items-center gap-2 flex-shrink-0">
                    <MessageSquare className="w-5 h-5 text-violet-500" />
                    Chat with this Video
                  </h3>

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1 mb-4 scrollbar-thin">
                    {chatMessages.length === 0 && (
                      <div className="flex flex-col items-center justify-center h-full text-center text-zinc-400 dark:text-zinc-600 gap-3">
                        <MessageSquare className="w-10 h-10 opacity-30" />
                        <p className="text-sm font-medium">Ask anything about the video.<br />Questions, clarifications, deeper dives — all welcome.</p>
                      </div>
                    )}
                    {chatMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          "flex",
                          msg.role === 'user' ? "justify-end" : "justify-start"
                        )}
                      >
                        <div
                          className={cn(
                            "max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed",
                            msg.role === 'user'
                              ? "bg-zinc-900 dark:bg-red-600 text-white rounded-br-sm"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-bl-sm"
                          )}
                        >
                          {msg.role === 'assistant' ? (
                            <div className="markdown-body">
                              <ReactMarkdown>{msg.content}</ReactMarkdown>
                            </div>
                          ) : (
                            msg.content
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Typing indicator */}
                    {chatLoading && (
                      <div className="flex justify-start">
                        <div className="bg-zinc-100 dark:bg-zinc-800 px-5 py-4 rounded-2xl rounded-bl-sm flex items-center gap-1.5">
                          {[0, 1, 2].map(i => (
                            <span
                              key={i}
                              className="w-2 h-2 bg-zinc-400 dark:bg-zinc-500 rounded-full inline-block animate-bounce"
                              style={{ animationDelay: `${i * 0.15}s` }}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Input */}
                  <div className="flex gap-3 flex-shrink-0">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={e => setChatInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendChat(); } }}
                      placeholder="Ask something about this video..."
                      className="flex-1 px-5 py-3.5 bg-zinc-50 dark:bg-zinc-950 border-2 border-zinc-200 dark:border-zinc-800 rounded-2xl text-sm text-zinc-900 dark:text-white outline-none focus:border-violet-500 dark:focus:border-violet-500 focus:ring-4 focus:ring-violet-500/15 transition-all"
                    />
                    <button
                      onClick={handleSendChat}
                      disabled={!chatInput.trim() || chatLoading}
                      className="px-5 py-3.5 bg-zinc-900 dark:bg-violet-600 hover:bg-zinc-800 dark:hover:bg-violet-500 text-white rounded-2xl transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 font-semibold text-sm shadow-md"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>
                </div>
              )}

            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* History Section */}
      {history.length > 0 && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="w-full max-w-4xl mt-6"
        >
          <div className="flex items-center justify-between mb-5 px-2">
            <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
              <History className="w-5 h-5" />
              <h2 className="font-semibold text-lg">Recent Summaries</h2>
            </div>
            <button 
              onClick={clearHistory}
              className="text-sm font-medium text-zinc-400 hover:text-red-500 dark:hover:text-red-400 transition-colors bg-white dark:bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800"
            >
              Clear History
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {history.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setUrl(item.url);
                  setSummary(item.summary);
                  setChatMessages([]);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full text-left p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl hover:border-red-300 dark:hover:border-red-500/50 hover:shadow-lg dark:hover:shadow-black/50 transition-all group"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4 overflow-hidden">
                    <div className="w-12 h-12 bg-red-50 dark:bg-zinc-800 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:bg-red-100 dark:group-hover:bg-zinc-700 transition-colors">
                      <Youtube className="w-6 h-6 text-red-600 dark:text-red-500" />
                    </div>
                    <div className="overflow-hidden">
                      {/* Feature 4: Friendly history label */}
                      <p className="font-semibold text-zinc-900 dark:text-white truncate mb-1">
                        YouTube Video • {new Date(item.timestamp).toLocaleDateString()}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {item.summary.shortSummary.substring(0, 55)}...
                      </p>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {/* Footer */}
      <footer className="mt-20 pb-8 text-center text-zinc-400 dark:text-zinc-500 text-sm font-medium">
        <p>© {new Date().getFullYear()} TubeDigest • Powered by Gemini AI</p>
      </footer>
    </div>
  );
}
