import { useState, useRef, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import LandingBackground from './components/LandingBackground';
import Logo from './components/Logo';
import type { ChatMode, FAQ, Message } from './types';
import { generateBotResponse, matchedFAQ, defaultReplySuggestions } from './utils/responseEngine';
import { matchJobs, parseResumeFile, buildResumeAnalysis, validateResumeFile, NO_PDF_TEXT_ERROR, NO_DOCX_TEXT_ERROR, jobDepartments, filterJobs, loadLastResume, saveLastResume, type ExtractedResume } from './utils/resumeParser';
import { jobRoles, employeeHelpFAQs } from './data/mockData';
import { helpCategories, filterHelpTopics } from './utils/helpTopics';
import { LEAVE_TYPES, emptyLeaveForm, validateLeaveForm, calculateLeave } from './utils/leaveBalance';
import type { LeaveForm, LeaveField, LeaveResult } from './utils/leaveBalance';
import {
  validateApplication, loadApplications, saveApplications, hasApplied, createApplication, withdrawApplication,
  MAX_NOTE_LENGTH, prefillFromResume, APPLICATION_STAGES, applicationStage, type Application, type ApplicationForm, type ApplicationErrors
} from './utils/applications';
import type { JobRole } from './types';
import { saveTicket } from './utils/ticketApi';
import { loadSavedChat, persistChat, MAX_NAME, type ChatMeta } from './utils/savedChat';
import { archiveChat, entryTitle, loadHistory, persistHistory, removeEntry, renameEntry, searchEntries, togglePin, MAX_PINNED, type HistoryEntry } from './utils/history';
import { readStored, writeStored } from './utils/storage';
import { findMatches, stepIndex, sentHistory, recall, isRetryable, splitByQuery } from './utils/chatTools';
import { loadTickets, persistTickets, addTicket, setTicketStorage, removeTicket, STORAGE_LABEL, type Ticket } from './utils/tickets';
import {
  generateLLMResponse,
  isAIModeEnabled,
  getApiKey,
  saveApiKey,
  clearApiKey,
  getModel,
  saveModel,
  getProvider,
  saveProvider,
  testApiKey,
  providerMeta,
  PROVIDERS,
  type Provider,
  type LLMHistoryItem,
  fallbackNote
} from './utils/llmClient';
import './App.css';

// Quick-reply suggestions shown at the start of a conversation
const SUGGESTIONS: Record<ChatMode, string[]> = {
  recruitment: [
    'What job openings do you have?',
    'How do I apply?',
    "What's the interview process?",
    'Do you offer internships?'
  ],
  'employee-help': [
    'How do I apply for sick leave?',
    'When is salary credited?',
    'How do I reset my password?',
    'What does health insurance cover?'
  ]
};

const MAX_INPUT_LENGTH = 1000;

const THEME_KEY = 'dualmind.theme';

function App() {
  const [saved] = useState(loadSavedChat);
  const [restoreFailed, setRestoreFailed] = useState(saved.reset); // saved chat was corrupt and got cleared
  const [dark, setDark] = useState(() => readStored(THEME_KEY) === 'dark');
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    writeStored(THEME_KEY, next ? 'dark' : 'light');
  };
  const [currentMode, setCurrentMode] = useState<ChatMode | null>(saved.mode); // null = no mode selected yet
  const [messages, setMessages] = useState<Message[]>(saved.messages);
  const [chatMeta, setChatMeta] = useState<ChatMeta>(saved.meta); // name/pin carried by a reopened chat so archiving it again keeps them
  const [copiedId, setCopiedId] = useState<{ id: string; ok: boolean } | null>(null); // Copy button feedback
const [expandedCitations, setExpandedCitations] = useState<Set<string>>(new Set());
  const [inputMessage, setInputMessage] = useState('');
const [showSearch, setShowSearch] = useState(false);
const [searchQuery, setSearchQuery] = useState('');
const [matchPos, setMatchPos] = useState(0);
const recallIndex = useRef(-1); // position in the ↑ recall history, -1 while typing a fresh message
  const [showResumeUpload, setShowResumeUpload] = useState(false);
  const [resumeError, setResumeError] = useState('');
  const [parsingFile, setParsingFile] = useState<string | null>(null); // file name while a resume is being analysed
  const [lastResume, setLastResume] = useState<{ resume: ExtractedResume; jobs: JobRole[] } | null>(() => {
    const resume = loadLastResume();
    return resume ? { resume, jobs: resume.experience < 1 ? [] : matchJobs(resume) } : null;
  }); // latest analysis, drives per-role Apply
  const [showEmailConfirmation, setShowEmailConfirmation] = useState(false);
  const [showTicketConfirmation, setShowTicketConfirmation] = useState(false);
  const [generatedTicketId, setGeneratedTicketId] = useState('');
  const [tickets, setTickets] = useState<Ticket[]>(loadTickets);
  const [showTickets, setShowTickets] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory); // earlier conversations, newest first
  const [showHistory, setShowHistory] = useState(false);
  const [deleteHistoryId, setDeleteHistoryId] = useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = useState('');
  const [renameId, setRenameId] = useState<string | null>(null); // history entry being renamed
  const [renameText, setRenameText] = useState('');
  const [isChatbotOpen, setIsChatbotOpen] = useState(false); // New state for chatbot visibility
  const [showFeedbackPopup, setShowFeedbackPopup] = useState(false); // New state for feedback popup
  const [feedbackText, setFeedbackText] = useState(''); // State for feedback input
  const [conversationSummary, setConversationSummary] = useState(''); // State for animated summary
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false); // State for summary animation
  const [showRoles, setShowRoles] = useState(false);
const [roleDept, setRoleDept] = useState('All');
const [applyJob, setApplyJob] = useState<JobRole | null>(null);
const emptyForm: ApplicationForm = { name: '', email: '', phone: '', note: '' };
const [appForm, setAppForm] = useState<ApplicationForm>(emptyForm);
const [appErrors, setAppErrors] = useState<ApplicationErrors>({});
const [applications, setApplications] = useState<Application[]>(loadApplications);
const [showApps, setShowApps] = useState(false);
const [showTopics, setShowTopics] = useState(false);
const [showLeave, setShowLeave] = useState(false);
const [leaveForm, setLeaveForm] = useState<LeaveForm>(emptyLeaveForm);
const [leaveErrors, setLeaveErrors] = useState<Record<string, string>>({});
const [leaveResult, setLeaveResult] = useState<LeaveResult[] | null>(null);
const [topicCat, setTopicCat] = useState('All');
const [topicQuery, setTopicQuery] = useState('');
const [topicOpen, setTopicOpen] = useState<string | null>(null);
const [withdrawRef, setWithdrawRef] = useState<string | null>(null);
const [showSettings, setShowSettings] = useState(false); // AI mode settings modal
  const [providerInput, setProviderInput] = useState<Provider>(getProvider());
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState(getModel());
  const [keyTest, setKeyTest] = useState<'idle' | 'testing' | { ok: boolean; msg: string }>('idle');
  const [aiEnabled, setAiEnabled] = useState(isAIModeEnabled());
  const [isBotTyping, setIsBotTyping] = useState(false); // Typing indicator while AI mode responds
  const [slowHint, setSlowHint] = useState(false); // "Still working…" after 10s of typing
  useEffect(() => {
    if (!isBotTyping) {
      setSlowHint(false);
      return;
    }
    const t = window.setTimeout(() => setSlowHint(true), 10000);
    return () => window.clearTimeout(t);
  }, [isBotTyping]);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  const [showJump, setShowJump] = useState(false); // user scrolled away from the newest message
  const scrolledAway = useRef(false); // mirror of showJump for the auto-scroll effect (no re-run on scroll)
  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null); // Ref for input field focus
  const messagesEndRef = useRef<HTMLDivElement>(null); // Anchor for auto-scroll
  const pendingTimeouts = useRef<number[]>([]);

  // Every delayed action goes through schedule() so a mode switch or "New Chat"
  // can cancel stale bot replies before they land in the wrong conversation
  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    pendingTimeouts.current.push(id);
    return id;
  };
  // Epoch guards async work (LLM calls) the same way clearing timeouts guards
  // delayed work: bump it on reset and stale promises drop their results
  const conversationEpoch = useRef(0);
  const aiAbort = useRef<AbortController | null>(null); // Stop button / reset cancels the in-flight AI call
  const clearPendingTimeouts = () => {
    pendingTimeouts.current.forEach((id) => clearTimeout(id));
    pendingTimeouts.current = [];
    conversationEpoch.current += 1;
    aiAbort.current?.abort();
  };
  useEffect(() => clearPendingTimeouts, []);

  const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Persist the conversation; no mode (home / New Chat) means nothing to keep
  useEffect(() => persistChat(currentMode, messages, chatMeta), [currentMode, messages, chatMeta]);

  // Keep the newest message in view, unless the user scrolled up to read and the new
  // message is the bot's (their own sent message always scrolls down)
  useEffect(() => {
    if (messages.length <= 1) scrolledAway.current = false; // fresh chat: the old scroll container is gone
    if (scrolledAway.current && messages[messages.length - 1]?.sender !== 'user') return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Delayed focus must not steal the caret from the search bar or a modal field (opened in the meantime)
  const focusChatInput = () => {
    if (!document.activeElement?.closest('[role="search"], [role="dialog"]')) inputRef.current?.focus();
  };

  // Auto-focus input when chatbot opens or mode is selected
  useEffect(() => {
    if (isChatbotOpen && currentMode && inputRef.current) {
      // Small delay to ensure the input is rendered
      const id = window.setTimeout(focusChatInput, 100);
      return () => clearTimeout(id);
    }
  }, [isChatbotOpen, currentMode]);

  // Esc closes the widget (unless a modal is on top); focus returns to the launcher once it remounts
  const anyModalOpen = showResumeUpload || showEmailConfirmation || showTicketConfirmation || showFeedbackPopup || showSettings || showRoles || !!applyJob || showApps || showTopics || showLeave || showTickets || showHistory;
  useEffect(() => {
    if (!isChatbotOpen || anyModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showSearch) closeSearch(); // first Esc closes the search bar, the next one closes the chat
      else setIsChatbotOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isChatbotOpen, anyModalOpen, showSearch]);

  // Esc dismisses the settings, resume-upload and feedback modals (same as their Cancel/close buttons).
  // The confirmation modals are left alone: they carry a result the user should acknowledge.
  useEffect(() => {
    if (!showSettings && !showResumeUpload && !showFeedbackPopup && !showRoles && !applyJob && !showApps && !showTopics && !showLeave && !showTickets && !showHistory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setShowSettings(false);
      setShowRoles(false);
      setApplyJob(null);
      setShowApps(false);
      setShowTopics(false);
      setShowLeave(false);
      setShowTickets(false);
      setShowHistory(false);
      setRenameId(null);
      setHistoryQuery('');
      setShowResumeUpload(false);
      if (showFeedbackPopup) {
        setShowFeedbackPopup(false);
        setFeedbackText('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSettings, showResumeUpload, showFeedbackPopup, showRoles, applyJob, showApps, showTopics, showLeave, showTickets, showHistory]);

  // Focus trap: while a modal is open Tab cycles inside the topmost one, and focus returns to the trigger on close.
  useEffect(() => {
    if (!anyModalOpen) return;
    const trigger = document.activeElement as HTMLElement | null;
    const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
    const items = () => {
      const modals = document.querySelectorAll<HTMLElement>('[data-dm-modal]');
      const top = modals[modals.length - 1];
      return top ? Array.from(top.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];
    };
    const inModal = (el: Element | null) => !!el && Array.from(document.querySelectorAll('[data-dm-modal]')).some(m => m.contains(el));
    if (!inModal(document.activeElement)) items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const list = items();
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1], active = document.activeElement;
      if (!inModal(active) || (e.shiftKey && active === first)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (trigger?.isConnected) trigger.focus();
    };
  }, [anyModalOpen]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !isChatbotOpen) launcherRef.current?.focus();
    wasOpen.current = isChatbotOpen;
  }, [isChatbotOpen]);

  const matches = showSearch ? findMatches(messages, searchQuery) : [];
  const activeMatch = matches.length ? matches[Math.min(matchPos, matches.length - 1)] : null;
  const closeSearch = () => {
    setShowSearch(false);
    setSearchQuery('');
    setMatchPos(0);
  };
  const stepMatch = (dir: 1 | -1) => setMatchPos(p => stepIndex(Math.min(p, matches.length - 1), matches.length, dir));
  // Bring the current match into view whenever it changes
  useEffect(() => {
    if (activeMatch) document.getElementById(`dm-msg-${activeMatch}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeMatch]);

  // ↑ / ↓ in the input walk through what the user already sent (shell-style), so a question can be edited and resent
  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') return handleSendMessage();
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || (inputMessage && recallIndex.current < 0)) return;
    const r = recall(sentHistory(messages), recallIndex.current, e.key === 'ArrowUp' ? 'up' : 'down');
    if (!r) return;
    e.preventDefault();
    recallIndex.current = r.index;
    setInputMessage(r.text);
  };

  const handleSendMessage = (textOverride?: string) => {
    const text = (textOverride ?? inputMessage).trim();
    if (!text || !currentMode) return;
    const mode = currentMode;
    const userInput = text;
    const newMessage: Message = {
      id: makeId(),
      content: userInput,
      sender: 'user',
      timestamp: new Date()
    };
    setMessages(prev => [...prev, newMessage]);
    setInputMessage('');
    recallIndex.current = -1;

    // Focus input after sending message
    schedule(focusChatInput, 100);

    const deliverBotResponse = (responseContent: string, citations?: FAQ[], retryText?: string) => {
      const botResponse: Message = {
        id: makeId(),
        content: responseContent,
        sender: 'bot',
        timestamp: new Date(),
        citations,
        retryText
      };
      setMessages(prev => [...prev, botResponse]);

      // Add mode-specific satisfaction check after bot response (except for special messages)
      if (!responseContent.includes('🎉') && !responseContent.includes('🎫') && !responseContent.includes('📄')) {
        schedule(() => {
          const satisfactionMessage: Message = {
            id: makeId(),
            content: mode === 'recruitment'
              ? "Would you like to apply for job opportunities we are serving? If yes, please upload your CV below and we'll check where you are suitable!"
              : "Are you satisfied with this response, or would you like to ask more questions?",
            sender: 'bot',
            timestamp: new Date(),
            isSatisfactionCheck: true,
            mode
          };
          setMessages(prev => [...prev, satisfactionMessage]);
        }, 1500);
      }
    };

    if (aiEnabled) {
      // AI mode: grounded LLM answer; falls back to the rule engine on any error
      const epoch = conversationEpoch.current;
      const history: LLMHistoryItem[] = messages
        .filter(msg => !msg.isSatisfactionCheck)
        .slice(-6)
        .map(msg => ({
          role: msg.sender === 'user' ? ('user' as const) : ('assistant' as const),
          content: msg.content
        }));

      setIsBotTyping(true);
      const ctrl = new AbortController();
      aiAbort.current = ctrl;
      generateLLMResponse(userInput, mode, history, ctrl.signal).then((result) => {
        if (conversationEpoch.current !== epoch) return; // conversation was reset
        setIsBotTyping(false);
        let content = result.content ?? generateBotResponse(userInput, mode);
        if (!result.content) {
          content += fallbackNote(result);
        }
        deliverBotResponse(content, result.excerpts, isRetryable(result) ? userInput : undefined);
      });
      return;
    }

    // Rule engine: generate the reply once and reuse it for the satisfaction check
    const responseContent = generateBotResponse(userInput, mode);
    const matched = matchedFAQ(userInput, mode);
    schedule(() => deliverBotResponse(responseContent, matched ? [matched] : undefined), 1000);
  };

  // Plain-text transcript download; quick-reply/satisfaction prompts are UI chrome, so they are left out
  const exportConversation = () => {
    const lines = messages
      .filter(m => !m.isSatisfactionCheck)
      .map(m => `[${m.timestamp.toLocaleString()}] ${m.sender === 'user' ? 'You' : 'HR Buddy'}: ${m.content.replace(/\*\*/g, '').replace(/^\*(Source:.*)\*$/gm, '$1')}`);
    const url = URL.createObjectURL(new Blob([lines.join('\n\n') + '\n'], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `hr-buddy-chat-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyMessage = async (m: Message) => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(m.content.replace(/\*\*/g, '').replace(/^\*(Source:.*)\*$/gm, '$1'));
    } catch {
      ok = false; // insecure context or permission denied
    }
    setCopiedId({ id: m.id, ok });
    setTimeout(() => setCopiedId(c => (c?.id === m.id ? null : c)), 1500);
  };

  const handleModeChange = (mode: ChatMode) => {
    setHistory(h => archiveChat(h, currentMode, messages, chatMeta)); // switching mode replaces the chat: keep the old one
    setChatMeta({});
    clearPendingTimeouts();
    setIsBotTyping(false);
    setCurrentMode(mode);
    recallIndex.current = -1;
    closeSearch();
    setMessages([{
      id: makeId(),
      content: mode === 'recruitment'
        ? "Welcome to the Recruitment Assistant! I can help you with job applications, resume reviews, and career guidance. How can I assist you today?"
        : "Welcome to the Employee Help Desk! I can help you with HR queries, IT support, workplace issues, and general employee assistance. How can I help you today?",
      sender: 'bot',
      timestamp: new Date()
    }]);
  };

  const generateTicketId = (): string => {
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.random().toString(36).substring(2, 5).toUpperCase();
    return `TKT-${timestamp}-${random}`;
  };

  const generateConversationSummary = (msgs: Message[]) => {
    const userMessages = msgs.filter(msg => msg.sender === 'user');
    
    if (userMessages.length === 0) return '';
    
    const firstUserMessage = userMessages[0].content;
    
    return `📋 Conversation Summary

Initial Query: ${firstUserMessage}

Status: Issue not fully resolved - requires additional support`;
  };

  const handleSatisfactionResponse = (isSatisfied: boolean, mode: ChatMode) => {
    if (mode === 'recruitment') {
      if (isSatisfied) {
        // Show CV upload option for recruitment
        setResumeError('');
        setShowResumeUpload(true);
      } else {
        // Thank you message for recruitment
        const thankYouMessage = {
          id: makeId(),
          content: "🎉 Thank you for visiting our Recruitment Assistant! We appreciate your interest. Feel free to come back anytime when you're ready to explore career opportunities with us. Good luck with your job search!",
          sender: 'bot' as const,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, thankYouMessage]);
      }
    } else {
      // Employee Help Desk mode
      if (isSatisfied) {
        // End conversation with satisfaction message
        const satisfactionMessage = {
          id: makeId(),
          content: "🎉 Thank you for using HR Buddy! We're glad we could help you today. Feel free to start a new conversation anytime you need assistance.",
          sender: 'bot' as const,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, satisfactionMessage]);
      } else {
        // Generate and show animated summary first
        setIsGeneratingSummary(true);
        setConversationSummary('');
        setShowFeedbackPopup(true);
        
        // Simulate summary generation with animation
        const summary = generateConversationSummary(messages);
        let currentSummary = '';
        let index = 0;
        
        const typeSummary = () => {
          if (index < summary.length) {
            currentSummary += summary[index];
            setConversationSummary(currentSummary);
            index++;
            schedule(typeSummary, 30); // Typing speed
          } else {
            setIsGeneratingSummary(false);
          }
        };

        schedule(typeSummary, 500); // Start typing after 500ms
      }
    }
  };

  const handleFeedbackSubmit = () => {
    // Close feedback popup
    setShowFeedbackPopup(false);

    // Generate ticket and show popup
    const ticketId = generateTicketId();
    setGeneratedTicketId(ticketId);
    setShowTicketConfirmation(true);

    // Best-effort save to the optional MongoDB backend (no-op if not deployed)
    const firstUserMessage = messages.find((m) => m.sender === 'user')?.content ?? '';
    const mode = currentMode ?? 'employee-help';
    setTickets(prev => addTicket(prev, {
      id: ticketId, mode, summary: firstUserMessage, feedback: feedbackText,
      createdAt: new Date().toISOString(), storage: 'pending'
    }));
    saveTicket({ ticketId, mode, feedback: feedbackText, initialQuery: firstUserMessage })
      .then(storage => setTickets(prev => setTicketStorage(prev, ticketId, storage)));

    const ticketMessage = {
      id: makeId(),
      content: ` Your support ticket has been created with reference ID: **${ticketId}**\n\nOur backend team will reach out to you shortly. You can also contact us directly using this reference number.`,
      sender: 'bot' as const,
      timestamp: new Date()
    };
    setMessages(prev => [...prev, ticketMessage]);

    // Clear feedback text
    setFeedbackText('');
  };

  useEffect(() => { persistTickets(tickets); }, [tickets]);
  useEffect(() => { persistHistory(history); }, [history]);

  // Open an earlier conversation; the one on screen is archived first so nothing is lost
  const visibleHistory = searchEntries(history, historyQuery);

  const openHistoryEntry = (e: HistoryEntry) => {
    clearPendingTimeouts();
    setIsBotTyping(false);
    setHistory(h => removeEntry(archiveChat(h, currentMode, messages, chatMeta), e.id));
    setChatMeta({ name: e.name, pinned: e.pinned });
    setCurrentMode(e.mode);
    setMessages(e.messages);
    setInputMessage('');
    recallIndex.current = -1;
    closeSearch();
    setShowJump(false);
    setShowHistory(false);
    setDeleteHistoryId(null);
    setRenameId(null);
    setHistoryQuery('');
  };

  const startNewConversation = () => {
    setHistory(h => archiveChat(h, currentMode, messages, chatMeta));
    setChatMeta({});
    setShowHistory(false);
    clearPendingTimeouts();
    setIsBotTyping(false);
    setCurrentMode(null);
    setMessages([]);
    setShowJump(false);
    setInputMessage('');
    recallIndex.current = -1;
    closeSearch();
    setShowResumeUpload(false);
    setParsingFile(null);
    setLastResume(null);
    saveLastResume(null);
    setShowRoles(false);
    setApplyJob(null);
    setShowApps(false);
    setShowTickets(false);
    setShowEmailConfirmation(false);
    setShowTicketConfirmation(false);
    setGeneratedTicketId('');
    setShowFeedbackPopup(false);
    setFeedbackText('');
    setConversationSummary('');
    setIsGeneratingSummary(false);
  };

  const toggleChatbot = () => {
    setIsChatbotOpen(!isChatbotOpen);
  };

  const openSettings = () => {
    const p = getProvider();
    setProviderInput(p);
    setApiKeyInput(getApiKey(p) ?? '');
    setModelInput(getModel(p));
    setKeyTest('idle');
    setShowSettings(true);
  };

  // Switching provider in the dropdown loads that provider's own saved key + model
  const handleProviderChange = (p: Provider) => {
    setProviderInput(p);
    setApiKeyInput(getApiKey(p) ?? '');
    setModelInput(getModel(p));
    setKeyTest('idle');
  };

  const handleTestKey = async () => {
    setKeyTest('testing');
    const r = await testApiKey(providerInput, apiKeyInput, modelInput);
    setKeyTest(r.content ? { ok: true, msg: '✅ Key works.' } : { ok: false, msg: `❌ ${r.detail ?? 'Test failed'}` });
  };

  const handleSettingsSave = () => {
    saveProvider(providerInput);
    saveApiKey(providerInput, apiKeyInput);
    saveModel(providerInput, modelInput);
    setAiEnabled(isAIModeEnabled());
    setShowSettings(false);
  };

  const handleClearApiKey = () => {
    saveProvider(providerInput);
    clearApiKey(providerInput);
    setApiKeyInput('');
    setAiEnabled(isAIModeEnabled());
  };

  const openApply = (job: JobRole, prefill?: Partial<ApplicationForm>) => {
    setAppForm({ ...emptyForm, ...prefill });
    setAppErrors({});
    setShowRoles(false);
    setApplyJob(job);
  };

  const submitApplication = () => {
    if (!applyJob) return;
    const errors = validateApplication(appForm);
    if (!errors.email && hasApplied(applications, applyJob.id, appForm.email)) {
      errors.email = 'This email has already applied for this role. See "My applications".';
    }
    setAppErrors(errors);
    if (Object.keys(errors).length) return;
    const app = createApplication(applyJob, appForm);
    const next = [app, ...applications];
    setApplications(next);
    saveApplications(next);
    setApplyJob(null);
    setMessages(prev => [...prev, {
      id: makeId(),
      content: `✅ **Application received for ${app.jobTitle}**\n\nReference ID: **${app.ref}**\n\nThe HR team will review it and email ${app.email} within 3-5 business days. You can review or withdraw it any time from **My applications**.`,
      sender: 'bot' as const,
      timestamp: new Date()
    }]);
  };

  const handleWithdraw = (ref: string) => {
    const next = withdrawApplication(applications, ref);
    setApplications(next);
    saveApplications(next);
    setWithdrawRef(null);
  };

  const handleProceedApplication = () => {
    const confirmationMessage = {
      id: makeId(),
      content: `✅ **Application Submitted Successfully!**\n\nYour profile has been forwarded to our backend team for review. Here's what happens next:\n\n• **Step 1**: HR team will review your application\n• **Step 2**: You'll receive an email confirmation\n• **Step 3**: Shortlisted candidates will be contacted\n• **Step 4**: Interview scheduling and process\n\n**Expected Timeline**: 3-5 business days\n\nThank you for considering us as your next career opportunity. We look forward to connecting with you! 🚀`,
      sender: 'bot' as const,
      timestamp: new Date()
    };
    setMessages(prev => [...prev, confirmationMessage]);
    setShowEmailConfirmation(true);
  };

  return (
    <Router>
      <div className="min-h-screen">
        <Routes>
          <Route path="/" element={
            <>
              <LandingBackground onStartChat={() => setIsChatbotOpen(true)} />
              
              {/* Logo Button to Control Chatbot - Only show when chatbot is closed */}
              {!isChatbotOpen && (
                <div style={{ position: 'fixed', bottom: '24px', right: '24px', zIndex: 10000, display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {/* Friendly label pill */}
                  <div style={{
                    backgroundColor: 'white',
                    color: '#0f172a',
                    padding: '10px 16px',
                    borderRadius: '14px',
                    fontSize: '14px',
                    fontWeight: 600,
                    boxShadow: '0 8px 24px -8px rgba(15, 23, 42, 0.25)',
                    whiteSpace: 'nowrap',
                    border: '1px solid #e2e8f0'
                  }}>
                    <span style={{ color: '#4f46e5' }}>Need help?</span> Chat with us 👋
                  </div>

                  <button
                    ref={launcherRef}
                    className="dm-launcher dm-lift"
                    onClick={toggleChatbot}
                    aria-label="Open HR Buddy chat"
                    style={{
                      width: '66px',
                      height: '66px',
                      borderRadius: '50%',
                      backgroundColor: 'white',
                      border: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 12px 30px -6px rgba(79, 70, 229, 0.45)',
                      position: 'relative',
                      padding: 0
                    }}
                  >
                    <Logo size={40} />
                  </button>
                </div>
              )}

              {/* Chatbot - Only show when isChatbotOpen is true */}
              {isChatbotOpen && (
                <div className={dark ? 'dm-window dm-dark' : 'dm-window'} style={{position: 'fixed', top: '24px', right: '24px', bottom: '24px', width: '420px', maxWidth: 'calc(100vw - 48px)', backgroundColor: 'white', borderRadius: '24px', boxShadow: 'var(--dm-shadow)', zIndex: 9999, display: 'flex', flexDirection: 'column', overflow: 'hidden'}}>
                        {/* Chatbot Header */}
                        <div className="dm-keep" style={{background: 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)', color: 'white', padding: '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px'}}>
                          <div style={{display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0}}>
                            <div style={{position: 'relative', width: '44px', height: '44px', flexShrink: 0, backgroundColor: 'white', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px -2px rgba(0,0,0,0.2)'}}>
                              <Logo size={32} />
                              <span style={{position: 'absolute', bottom: '-2px', right: '-2px', width: '13px', height: '13px', backgroundColor: '#4ade80', borderRadius: '50%', border: '2px solid #4338ca'}} />
                            </div>
                            <div style={{minWidth: 0}}>
                              <h1 style={{fontSize: '17px', fontWeight: 700, margin: 0, letterSpacing: '-0.01em', whiteSpace: 'nowrap'}}>HR Buddy</h1>
                              <p style={{fontSize: '13px', color: '#c7d2fe', margin: '2px 0 0', display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
                                {currentMode === null ? 'Choose your assistance mode' :
                                 currentMode === 'recruitment' ? 'Recruitment & Career Support' : 'Employee Help Desk'}
                                {aiEnabled && (
                                  <span style={{backgroundColor: 'rgba(255,255,255,0.2)', padding: '1px 7px', borderRadius: '99px', fontSize: '11px', fontWeight: 600}}>⚡ AI</span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div style={{display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0}}>
                            {currentMode && (
                              <>
                                <button
                                  className="dm-lift"
                                  onClick={() => handleModeChange(currentMode === 'recruitment' ? 'employee-help' : 'recruitment')}
                                  style={{padding: '7px 12px', backgroundColor: 'rgba(255,255,255,0.16)', border: 'none', borderRadius: '10px', color: 'white', cursor: 'pointer', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px'}}
                                  title="Switch assistant mode"
                                >
                                  <svg width="15" height="15" fill="currentColor" viewBox="0 0 24 24" style={{flexShrink: 0}}>
                                    <path d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/>
                                  </svg>
                                  <span className="dm-hide-sm">Switch</span>
                                </button>
                                <button
                                  className="dm-lift"
                                  onClick={startNewConversation}
                                  style={{padding: '7px 10px', backgroundColor: 'rgba(255,255,255,0.16)', border: 'none', borderRadius: '10px', color: 'white', cursor: 'pointer', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center'}}
                                  title="Start a new conversation"
                                >
                                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
                                    <path d="M3 3v5h5"/>
                                  </svg>
                                </button>
                                <button
                                  className="dm-lift"
                                  onClick={() => (showSearch ? closeSearch() : setShowSearch(true))}
                                  aria-label="Search this conversation"
                                  aria-expanded={showSearch}
                                  style={{padding: '7px 10px', backgroundColor: showSearch ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.16)', border: 'none', borderRadius: '10px', color: 'white', cursor: 'pointer', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center'}}
                                  title="Search this conversation"
                                >
                                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                                    <circle cx="11" cy="11" r="7"/>
                                    <path d="M21 21l-4.3-4.3"/>
                                  </svg>
                                </button>
                                <button
                                  className="dm-lift"
                                  onClick={exportConversation}
                                  aria-label="Download conversation as a text file"
                                  style={{padding: '7px 10px', backgroundColor: 'rgba(255,255,255,0.16)', border: 'none', borderRadius: '10px', color: 'white', cursor: 'pointer', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center'}}
                                  title="Download conversation (.txt)"
                                >
                                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                                    <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16"/>
                                  </svg>
                                </button>
                              </>
                            )}
                            <button
                              className="dm-lift"
                              onClick={toggleTheme}
                              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
                              title={dark ? 'Light theme' : 'Dark theme'}
                              style={{padding: '8px', backgroundColor: 'rgba(255,255,255,0.16)', border: 'none', borderRadius: '10px', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'}}
                            >
                              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                                {dark
                                  ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>
                                  : <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>}
                              </svg>
                            </button>
                            <button
                              className="dm-lift"
                              onClick={openSettings}
                              style={{padding: '8px', backgroundColor: 'rgba(255,255,255,0.16)', border: 'none', borderRadius: '10px', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'}}
                              title="AI Mode Settings"
                            >
                              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <circle cx="12" cy="12" r="3"/>
                                <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h0a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h0a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v0a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/>
                              </svg>
                            </button>
                            <button
                              className="dm-lift"
                              onClick={toggleChatbot}
                              style={{padding: '8px', backgroundColor: 'rgba(255,255,255,0.16)', border: 'none', borderRadius: '10px', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'}}
                              title="Close Chatbot"
                            >
                              <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24">
                                <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                              </svg>
                            </button>
                          </div>
                        </div>

                {currentMode && showSearch && (
                  <div role="search" style={{display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 12px', backgroundColor: 'white', borderBottom: '1px solid #eef2f6'}}>
                    <input
                      autoFocus
                      type="search"
                      aria-label="Search messages"
                      placeholder="Search this conversation…"
                      value={searchQuery}
                      onChange={(e) => { setSearchQuery(e.target.value); setMatchPos(0); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); stepMatch(e.shiftKey ? -1 : 1); } }}
                      style={{flex: 1, minWidth: 0, padding: '7px 10px', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '13px', color: '#1e293b', outline: 'none'}}
                    />
                    <span role="status" style={{fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap'}}>
                      {!searchQuery.trim() ? '' : matches.length === 0 ? 'No matches' : `${Math.min(matchPos, matches.length - 1) + 1} of ${matches.length}`}
                    </span>
                    {['Previous match', 'Next match'].map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        aria-label={label}
                        title={label}
                        disabled={matches.length === 0}
                        onClick={() => stepMatch(i === 0 ? -1 : 1)}
                        style={{width: '28px', height: '28px', flexShrink: 0, border: '1px solid #e2e8f0', borderRadius: '8px', background: 'white', color: matches.length ? '#4338ca' : '#cbd5e1', cursor: matches.length ? 'pointer' : 'default', fontSize: '13px'}}
                      >
                        {i === 0 ? '↑' : '↓'}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label="Close search"
                      title="Close search"
                      onClick={closeSearch}
                      style={{width: '28px', height: '28px', flexShrink: 0, border: 'none', borderRadius: '8px', background: 'transparent', color: '#64748b', cursor: 'pointer', fontSize: '16px'}}
                    >
                      ×
                    </button>
                  </div>
                )}

                {/* Mode Selection Screen */}
                {currentMode === null ? (
                  <div style={{
                    flex: 1,
                    padding: '32px 24px',
                    background: 'linear-gradient(180deg, #f8fafc 0%, #eef1f6 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative'
                  }}>
                    {/* Overlay for better text readability */}
                    <div style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      background: 'linear-gradient(180deg, rgba(248,250,252,0.92) 0%, rgba(241,245,249,0.96) 100%)'
                    }}></div>
                    <div style={{textAlign: 'center', marginBottom: '28px', position: 'relative', zIndex: 1}}>
                      <h2 style={{fontSize: '22px', fontWeight: 800, color: '#0f172a', margin: '0 0 6px 0', letterSpacing: '-0.02em'}}>👋 Welcome to HR Buddy</h2>
                      <p style={{fontSize: '15px', color: '#64748b', margin: 0}}>How can I help you today?</p>
                    </div>
                    {restoreFailed && (
                      <div role="status" style={{position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '8px', maxWidth: '320px', marginBottom: '20px', padding: '10px 12px', borderRadius: '12px', background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', fontSize: '13px', lineHeight: 1.4}}>
                        <span>Your previous chat couldn't be restored, so we started fresh.</span>
                        <button onClick={() => setRestoreFailed(false)} aria-label="Dismiss" style={{border: 'none', background: 'transparent', color: '#92400e', cursor: 'pointer', fontSize: '16px', lineHeight: 1}}>×</button>
                      </div>
                    )}

                    <div style={{display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', maxWidth: '340px', position: 'relative', zIndex: 1}}>
                      {[
                        { mode: 'recruitment' as ChatMode, emoji: '💼', accent: '#4f46e5', bg: '#eef2ff', title: 'Recruitment Assistant', desc: 'Job openings, resume review & applications' },
                        { mode: 'employee-help' as ChatMode, emoji: '🏢', accent: '#10b981', bg: '#ecfdf5', title: 'Employee Help Desk', desc: 'Leave, payroll, IT support & HR policies' }
                      ].map((card) => (
                        <button
                          key={card.mode}
                          className="dm-lift"
                          onClick={() => handleModeChange(card.mode)}
                          style={{
                            padding: '18px 18px',
                            backgroundColor: 'white',
                            border: '1px solid #e2e8f0',
                            borderRadius: '18px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '14px',
                            boxShadow: '0 6px 18px -8px rgba(15,23,42,0.15)',
                            textAlign: 'left'
                          }}
                          onMouseOver={(e) => {
                            e.currentTarget.style.borderColor = card.accent;
                            e.currentTarget.style.boxShadow = `0 12px 28px -10px ${card.accent}66`;
                          }}
                          onMouseOut={(e) => {
                            e.currentTarget.style.borderColor = '#e2e8f0';
                            e.currentTarget.style.boxShadow = '0 6px 18px -8px rgba(15,23,42,0.15)';
                          }}
                        >
                          <div style={{width: '52px', height: '52px', flexShrink: 0, background: card.bg, borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '26px'}}>
                            {card.emoji}
                          </div>
                          <div style={{flex: 1}}>
                            <h3 style={{fontSize: '16px', fontWeight: 700, color: '#0f172a', margin: '0 0 3px 0'}}>{card.title}</h3>
                            <p style={{fontSize: '13px', color: '#64748b', margin: 0, lineHeight: 1.4}}>{card.desc}</p>
                          </div>
                          <svg width="20" height="20" fill="none" stroke={card.accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" style={{flexShrink: 0}}>
                            <path d="M9 18l6-6-6-6"/>
                          </svg>
                        </button>
                      ))}
                    </div>
                    {history.length > 0 && (
                      <button
                        className="dm-lift"
                        onClick={() => setShowHistory(true)}
                        style={{position: 'relative', zIndex: 1, marginTop: '16px', padding: '8px 16px', backgroundColor: 'white', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '999px', cursor: 'pointer', fontSize: '13px', fontWeight: 600}}
                      >
                        🕘 Chat history ({history.length})
                      </button>
                    )}
                    <p style={{fontSize: '12px', color: '#94a3b8', marginTop: '24px', position: 'relative', zIndex: 1, textAlign: 'center'}}>
                      Powered by DualMind · your data stays in your browser
                    </p>
                  </div>
                ) : (
                  /* Chat Messages Area */
                  <div className="dm-scroll" role="log" aria-live="polite" aria-label="Chat messages" onScroll={(e) => { const el = e.currentTarget; const away = el.scrollHeight - el.scrollTop - el.clientHeight > 120; scrolledAway.current = away; setShowJump(away); }} style={{flex: 1, padding: '18px 16px', overflowY: 'auto', background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)'}}>
                    {messages.map((message) => (
                      <div key={message.id} id={`dm-msg-${message.id}`} className="dm-msg" style={{
                        display: 'flex',
                        justifyContent: message.sender === 'user' ? 'flex-end' : 'flex-start',
                        marginBottom: '14px',
                        ...(matches.includes(message.id) ? { borderRadius: '20px', outline: message.id === activeMatch ? '3px solid #f59e0b' : '2px solid #fde68a', outlineOffset: '2px' } : {})
                      }}>
                        <div style={{
                          background: message.sender === 'user' ? 'linear-gradient(135deg, #6366f1, #4338ca)' : '#ffffff',
                          color: message.sender === 'user' ? 'white' : '#1e293b',
                          padding: '11px 15px',
                          borderRadius: '18px',
                          borderBottomRightRadius: message.sender === 'user' ? '5px' : '18px',
                          borderBottomLeftRadius: message.sender === 'user' ? '18px' : '5px',
                          maxWidth: '82%',
                          fontSize: '14px',
                          lineHeight: 1.5,
                          overflowWrap: 'break-word',
                          wordBreak: 'break-word',
                          boxShadow: message.sender === 'user' ? '0 6px 16px -6px rgba(79,70,229,0.5)' : '0 4px 12px -6px rgba(15,23,42,0.12)',
                          border: message.sender === 'user' ? 'none' : '1px solid #eef2f6'
                        }}>
                          <div style={{margin: 0, whiteSpace: 'pre-line'}}>
                            {message.content.split('\n').map((line: string, index: number) => {
                              if (line.startsWith('*Source:')) {
                                const name = line.replace(/\*/g, '').replace('Source:', '').trim();
                                const cited = message.citations?.filter(f => f.source === name);
                                if (cited?.length) {
                                  const open = expandedCitations.has(message.id);
                                  return (
                                    <div key={index} style={{ marginTop: '8px' }}>
                                      <button
                                        type="button"
                                        aria-expanded={open}
                                        onClick={() => setExpandedCitations(prev => {
                                          const next = new Set(prev);
                                          if (!next.delete(message.id)) next.add(message.id);
                                          return next;
                                        })}
                                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: '11px', color: '#4f46e5', fontStyle: 'italic', textDecoration: 'underline' }}
                                      >
                                        Source: {name} {open ? '▴' : '▾'}
                                      </button>
                                      {open && cited.map((f, i) => (
                                        <div key={i} style={{ marginTop: '6px', padding: '8px 10px', background: '#f8fafc', borderLeft: '3px solid #c7d2fe', borderRadius: '6px', fontSize: '12px', color: '#475569' }}>
                                          <strong>{f.question}</strong>
                                          <div>{f.answer}</div>
                                        </div>
                                      ))}
                                    </div>
                                  );
                                }
                                return (
                                  <div key={index} style={{
                                    fontSize: '11px',
                                    color: '#6b7280',
                                    fontStyle: 'italic',
                                    marginTop: '8px',
                                    opacity: 0.8
                                  }}>
                                    {line.replace(/\*/g, '')}
                                  </div>
                                );
                              }
                              // Check for bold text (e.g., **text**)
                              const highlight = (text: string) => showSearch
                                ? splitByQuery(text, searchQuery).map((part, i) => part.match
                                    ? <mark key={i} style={{background: message.id === activeMatch ? '#fbbf24' : '#fde68a', color: '#111827', borderRadius: '3px', padding: '0 1px'}}>{part.text}</mark>
                                    : part.text)
                                : text;
                              const renderableLine = line.split(/(\*\*[^*]+\*\*)/g).map((segment, segIndex) => {
                                if (segment.startsWith('**') && segment.endsWith('**')) {
                                  return <strong key={segIndex} style={{fontWeight: 'bold'}}>{highlight(segment.slice(2, -2))}</strong>;
                                }
                                return <span key={segIndex}>{highlight(segment)}</span>;
                              });
                              return <div key={index}>{renderableLine}</div>;
                            })}
                          </div>
                          <div style={{
                            fontSize: '12px',
                            marginTop: '4px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '12px'
                          }}>
                            <span style={{opacity: 0.7}}>{message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            {message.sender === 'bot' && !message.isSatisfactionCheck && (
                              <button
                                type="button"
                                onClick={() => copyMessage(message)}
                                aria-label="Copy this answer"
                                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: '11px', color: copiedId?.id === message.id && !copiedId.ok ? '#dc2626' : '#4f46e5' }}
                              >
                                {copiedId?.id === message.id ? (copiedId.ok ? 'Copied ✓' : 'Copy failed') : 'Copy'}
                              </button>
                            )}
                          </div>
                          
                          {/* Re-ask the same question after a transient AI failure (latest answer only) */}
                          {message.retryText && aiEnabled && !isBotTyping && !messages.slice(messages.indexOf(message) + 1).some(m => m.sender === 'user') && (
                            <button
                              type="button"
                              className="dm-lift"
                              onClick={() => handleSendMessage(message.retryText)}
                              style={{marginTop: '8px', padding: '6px 12px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '999px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}
                            >
                              ↻ Try AI again
                            </button>
                          )}

                          {/* Tappable example questions on the guided "no match" reply */}
                          {!isBotTyping && message.id === messages[messages.length - 1]?.id && defaultReplySuggestions(message.content).length > 0 && (
                            <div style={{display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px'}}>
                              {defaultReplySuggestions(message.content).map((q) => (
                                <button
                                  key={q}
                                  type="button"
                                  className="dm-lift"
                                  onClick={() => handleSendMessage(q)}
                                  style={{padding: '6px 12px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #e0e7ff', borderRadius: '999px', cursor: 'pointer', fontSize: '12px', fontWeight: 500}}
                                >
                                  {q}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Satisfaction Check Buttons */}
                          {message.isSatisfactionCheck && (
                            <div style={{
                              display: 'flex',
                              gap: '8px',
                              marginTop: '12px',
                              justifyContent: 'center'
                            }}>
                              <button
                                className="dm-lift"
                                onClick={() => handleSatisfactionResponse(true, message.mode ?? currentMode ?? 'employee-help')}
                                style={{
                                  padding: '9px 16px',
                                  backgroundColor: '#10b981',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: '999px',
                                  cursor: 'pointer',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  boxShadow: '0 4px 12px -5px rgba(16,185,129,0.6)'
                                }}
                              >
                                <svg width="14" height="14" fill="currentColor" viewBox="0 0 24 24">
                                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                                </svg>
                                {message.mode === 'recruitment' ? 'Yes, I want to apply' : "Yes, I'm satisfied"}
                              </button>
                              <button
                                className="dm-lift"
                                onClick={() => handleSatisfactionResponse(false, message.mode ?? currentMode ?? 'employee-help')}
                                style={{
                                  padding: '9px 16px',
                                  backgroundColor: 'white',
                                  color: '#64748b',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '999px',
                                  cursor: 'pointer',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}
                              >
                                <svg width="14" height="14" fill="currentColor" viewBox="0 0 24 24">
                                  <path d="M6 18L18 6M6 6l12 12"/>
                                </svg>
                                {message.mode === 'recruitment' ? 'No, thank you' : 'No, I need more help'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Quick-reply suggestion chips — only before the user's first message */}
                    {currentMode && !isBotTyping && !messages.some((m) => m.sender === 'user') && (
                      <div className="dm-msg" style={{display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '8px', paddingLeft: '2px'}}>
                        {SUGGESTIONS[currentMode].map((q) => (
                          <button
                            key={q}
                            className="dm-lift"
                            onClick={() => handleSendMessage(q)}
                            style={{
                              padding: '8px 14px',
                              backgroundColor: 'white',
                              color: '#4f46e5',
                              border: '1px solid #e0e7ff',
                              borderRadius: '999px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              fontWeight: 500,
                              boxShadow: '0 2px 8px -4px rgba(79,70,229,0.25)'
                            }}
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}

                    {aiEnabled && !online && (
                      <div role="status" style={{margin: '0 0 12px', padding: '8px 12px', borderRadius: '10px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', fontSize: '12px'}}>
                        📡 You're offline — AI mode is paused and answers come from the built-in knowledge base.
                      </div>
                    )}

                    {isBotTyping && (
                      <div className="dm-msg" style={{display: 'flex', justifyContent: 'flex-start', marginBottom: '14px'}}>
                        <div style={{
                          backgroundColor: '#ffffff',
                          padding: '14px 16px',
                          borderRadius: '18px',
                          borderBottomLeftRadius: '5px',
                          boxShadow: '0 4px 12px -6px rgba(15,23,42,0.12)',
                          border: '1px solid #eef2f6',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}>
                          <span className="dm-dot" />
                          <span className="dm-dot" />
                          <span className="dm-dot" />
                          {slowHint && (
                            <span role="status" style={{marginLeft: '6px', fontSize: '12px', color: '#64748b'}}>
                              Still working…
                            </span>
                          )}
                          {aiEnabled && (
                            <button
                              type="button"
                              onClick={() => aiAbort.current?.abort()}
                              aria-label="Stop AI answer"
                              style={{marginLeft: '8px', padding: '3px 10px', borderRadius: '999px', border: '1px solid #c7d2fe', background: '#ffffff', color: '#4338ca', fontSize: '12px', fontWeight: 600, cursor: 'pointer'}}
                            >
                              Stop
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                    {showJump && (
                      <div style={{position: 'sticky', bottom: 0, height: 0, display: 'flex', justifyContent: 'center'}}>
                        <button
                          type="button"
                          aria-label="Scroll to latest message"
                          onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
                          style={{transform: 'translateY(-100%)', marginBottom: '4px', padding: '6px 12px', borderRadius: '999px', border: '1px solid #c7d2fe', background: '#ffffff', color: '#4338ca', fontSize: '12px', fontWeight: 600, cursor: 'pointer', boxShadow: '0 2px 8px rgba(15,23,42,.15)'}}
                        >
                          ↓ Latest
                        </button>
                      </div>
                    )}
                  </div>
                )}
                
                {/* Quick Actions and Message Input - Only show when mode is selected */}
                {currentMode && (
                  <>
                    {/* Quick Actions */}
                    {history.length > 0 && (
                      <div style={{padding: '12px 16px 0', backgroundColor: 'white'}}>
                        <button
                          className="dm-lift"
                          onClick={() => setShowHistory(true)}
                          style={{width: '100%', padding: '10px', backgroundColor: 'white', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
                        >
                          🕘 Chat history ({history.length})
                        </button>
                      </div>
                    )}
                    {tickets.length > 0 && (
                      <div style={{padding: '12px 16px 0', backgroundColor: 'white'}}>
                        <button
                          className="dm-lift"
                          onClick={() => setShowTickets(true)}
                          style={{width: '100%', padding: '10px', backgroundColor: 'white', color: '#b45309', border: '1px solid #fcd34d', borderRadius: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
                        >
                          🎫 My tickets ({tickets.length})
                        </button>
                      </div>
                    )}
                    {currentMode === 'recruitment' && (
                      <div style={{padding: '12px 16px 0', backgroundColor: 'white', display: 'flex', flexDirection: 'column', gap: '8px'}}>
                        <button
                          className="dm-lift"
                          onClick={() => { setRoleDept('All'); setShowRoles(true); }}
                          style={{width: '100%', padding: '10px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
                        >
                          💼 Browse open roles ({jobRoles.length})
                        </button>
                        {applications.length > 0 && (
                          <button
                            className="dm-lift"
                            onClick={() => { setWithdrawRef(null); setShowApps(true); }}
                            style={{width: '100%', padding: '10px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
                          >
                            📋 My applications ({applications.length})
                          </button>
                        )}
                        <button
                          className="dm-lift"
                          onClick={() => { setResumeError(''); setShowResumeUpload(true); }}
                          style={{
                            width: '100%',
                            padding: '12px',
                            background: 'linear-gradient(135deg, #10b981, #059669)',
                            color: 'white',
                            border: 'none',
                            borderRadius: '12px',
                            cursor: 'pointer',
                            fontSize: '14px',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            boxShadow: '0 6px 16px -6px rgba(16,185,129,0.6)'
                          }}
                        >
                          <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                          </svg>
                          Upload Resume for AI Analysis
                        </button>
                      </div>
                    )}

                    {currentMode === 'employee-help' && (
                      <div style={{padding: '12px 16px 0', backgroundColor: 'white'}}>
                        <button
                          className="dm-lift"
                          onClick={() => { setTopicCat('All'); setTopicQuery(''); setTopicOpen(null); setShowTopics(true); }}
                          style={{width: '100%', padding: '10px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
                        >
                          📚 Browse help topics ({employeeHelpFAQs.length})
                        </button>
                        <button
                          className="dm-lift"
                          onClick={() => { setLeaveForm(emptyLeaveForm()); setLeaveErrors({}); setLeaveResult(null); setShowLeave(true); }}
                          style={{width: '100%', marginTop: '8px', padding: '10px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
                        >
                          🗓️ Leave balance calculator
                        </button>
                      </div>
                    )}

                    {/* Per-role Apply chips from the latest resume analysis */}
                    {lastResume && lastResume.jobs.length > 0 && (
                      <div style={{padding: '10px 16px 0', backgroundColor: 'white'}}>
                        <div style={{fontSize: '12px', color: '#64748b', marginBottom: '6px'}}>Apply directly (prefilled from your resume):</div>
                        <div style={{display: 'flex', gap: '6px', flexWrap: 'wrap'}}>
                          {lastResume.jobs.map(job => (
                            <button
                              key={job.id}
                              onClick={() => openApply(job, prefillFromResume(lastResume.resume))}
                              style={{padding: '6px 12px', fontSize: '13px', fontWeight: 500, color: '#4338ca', backgroundColor: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '999px', cursor: 'pointer'}}
                            >
                              Apply: {job.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Proceed Application Button - Shows only for successful matches */}
                    {(() => {
                      // Find the most recent resume analysis message
                      const resumeAnalysisMessages = messages.filter(msg => 
                        msg.content.includes('Resume Analysis Complete!')
                      );
                      
                      if (resumeAnalysisMessages.length === 0) return false;
                      
                      const mostRecentAnalysis = resumeAnalysisMessages[resumeAnalysisMessages.length - 1];
                      
                      // Check if the most recent analysis shows approval
                      return mostRecentAnalysis.content.includes('Congratulations! You are eligible') && 
                             !mostRecentAnalysis.content.includes("We're sorry, but we couldn't find a perfect match") && 
                             !mostRecentAnalysis.content.includes("Application Rejected");
                    })() && (
                      <div style={{padding: '12px 16px 0', backgroundColor: 'white'}}>
                        <button
                          className="dm-lift"
                          onClick={handleProceedApplication}
                          style={{
                            width: '100%',
                            padding: '12px',
                            background: 'linear-gradient(135deg, #6366f1, #4338ca)',
                            color: 'white',
                            border: 'none',
                            borderRadius: '12px',
                            cursor: 'pointer',
                            fontSize: '14px',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            boxShadow: '0 6px 16px -6px rgba(79,70,229,0.6)'
                          }}
                        >
                          <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                          </svg>
                          Proceed with Application
                        </button>
                      </div>
                    )}

                    {/* Message Input */}
                    <div style={{padding: '14px 16px', borderTop: '1px solid #eef2f6', backgroundColor: 'white'}}>
                      <div style={{display: 'flex', gap: '10px', alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: '26px', padding: '5px 5px 5px 8px', border: '1px solid #e2e8f0', transition: 'border-color 0.15s ease'}}>
                        <input
                          ref={inputRef}
                          type="text"
                          maxLength={MAX_INPUT_LENGTH}
                          value={inputMessage}
                          onChange={(e) => { recallIndex.current = -1; setInputMessage(e.target.value); }}
                          onKeyDown={onInputKeyDown}
                          onFocus={(e) => { e.currentTarget.parentElement!.style.borderColor = '#818cf8'; }}
                          onBlur={(e) => { e.currentTarget.parentElement!.style.borderColor = '#e2e8f0'; }}
                          placeholder="Type your message…"
                          style={{flex: 1, minWidth: 0, padding: '9px 8px', border: 'none', backgroundColor: 'transparent', outline: 'none', fontSize: '14px', color: '#1e293b'}}
                        />
                        <button
                          className="dm-lift"
                          onClick={() => handleSendMessage()}
                          disabled={!inputMessage.trim()}
                          aria-label="Send message"
                          style={{
                            width: '40px',
                            height: '40px',
                            flexShrink: 0,
                            background: inputMessage.trim() ? 'linear-gradient(135deg, #6366f1, #4338ca)' : '#cbd5e1',
                            color: 'white',
                            border: 'none',
                            borderRadius: '50%',
                            cursor: inputMessage.trim() ? 'pointer' : 'not-allowed',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: inputMessage.trim() ? '0 4px 12px -4px rgba(79,70,229,0.6)' : 'none'
                          }}
                        >
                          <svg width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                            <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/>
                          </svg>
                        </button>
                      </div>
                      {inputMessage.length >= MAX_INPUT_LENGTH * 0.8 && (
                        <div aria-live="polite" style={{marginTop: '4px', textAlign: 'right', fontSize: '12px', color: inputMessage.length >= MAX_INPUT_LENGTH ? '#dc2626' : '#64748b'}}>
                          {inputMessage.length}/{MAX_INPUT_LENGTH}
                        </div>
                      )}
                    </div>
                  </>
                )}
                </div>
              )}

              {/* Resume Upload Modal */}
              {showResumeUpload && (
                <div data-dm-modal role="dialog" aria-modal="true" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 10000
                }}>
                  <div style={{
                    backgroundColor: 'white',
                    borderRadius: '12px',
                    padding: '24px',
                    maxWidth: '500px',
                    width: '90%',
                    maxHeight: '80vh',
                    overflow: 'auto'
                  }}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Upload Resume</h2>
                      <button 
                        onClick={() => setShowResumeUpload(false)}
                        style={{
                          background: 'none',
                          border: 'none',
                          fontSize: '24px',
                          cursor: 'pointer',
                          color: '#6b7280'
                        }}
                      >
                        ×
                      </button>
                    </div>
                    
                    <div style={{
                      border: '2px dashed #d1d5db',
                      borderRadius: '8px',
                      padding: '40px 20px',
                      textAlign: 'center',
                      backgroundColor: '#f9fafb'
                    }}>
                      <svg width="48" height="48" fill="none" stroke="#6b7280" viewBox="0 0 24 24" style={{margin: '0 auto 16px'}}>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                      </svg>
                      <p style={{margin: '0 0 16px', color: '#6b7280'}}>Upload your resume (PDF, DOC, DOCX)</p>
                      <input 
                        type="file" 
                        accept=".pdf,.doc,.docx"
                        style={{display: 'none'}}
                        id="resume-upload"
                        disabled={!!parsingFile}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = ''; // allow re-picking the same file after an error
                          if (!file) return;
                          const error = validateResumeFile(file);
                          setResumeError(error ?? '');
                          if (error) return;
                          // Simulated analysis delay; cancelled if the user resets the chat
                          setParsingFile(file.name);
                          schedule(() => {
                            parseResumeFile(file).then((resume) => {
                              const analysisMessage: Message = {
                                id: makeId(),
                                content: buildResumeAnalysis(file.name, resume),
                                sender: 'bot',
                                timestamp: new Date()
                              };
                              setMessages(prev => [...prev, analysisMessage]);
                              setLastResume({ resume, jobs: resume.experience < 1 ? [] : matchJobs(resume) });
                              saveLastResume(resume);
                              setParsingFile(null);
                              setShowResumeUpload(false);
                            }).catch((err) => {
                              setParsingFile(null);
                              setResumeError(err instanceof Error && (err.message === NO_PDF_TEXT_ERROR || err.message === NO_DOCX_TEXT_ERROR) ? err.message : "We couldn't read this file. Please try again or choose a different resume.");
                            });
                          }, 2000);
                        }}
                      />
                      <label 
                        htmlFor="resume-upload"
                        style={{
                          display: 'inline-block',
                          padding: '12px 24px',
                          backgroundColor: parsingFile ? '#93c5fd' : '#3b82f6',
                          color: 'white',
                          borderRadius: '8px',
                          cursor: parsingFile ? 'not-allowed' : 'pointer',
                          pointerEvents: parsingFile ? 'none' : 'auto',
                          fontSize: '14px',
                          fontWeight: '500'
                        }}
                      >
                        {parsingFile ? 'Analysing…' : 'Choose File'}
                      </label>
                      {parsingFile && (
                        <p role="status" style={{margin: '12px 0 0', fontSize: '14px', color: '#4f46e5'}}>
                          <span aria-hidden="true" style={{display: 'inline-block', width: '12px', height: '12px', marginRight: '8px', border: '2px solid #c7d2fe', borderTopColor: '#4f46e5', borderRadius: '50%', animation: 'spin 0.8s linear infinite', verticalAlign: '-1px'}} />
                          Reading {parsingFile}…
                        </p>
                      )}
                      {resumeError && (
                        <p role="alert" style={{margin: '12px 0 0', fontSize: '14px', color: '#dc2626'}}>{resumeError}</p>
                      )}
                    </div>
                    
                    <div style={{marginTop: '16px', fontSize: '14px', color: '#6b7280'}}>
                      <p style={{margin: 0}}>✅ AI-powered analysis</p>
                      <p style={{margin: '4px 0 0'}}>✅ Skill extraction</p>
                      <p style={{margin: '4px 0 0'}}>✅ Job recommendations</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Email Confirmation Popup */}
              {showEmailConfirmation && (
                <div data-dm-modal role="dialog" aria-modal="true" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 10000
                }}>
                  <div style={{
                    backgroundColor: 'white',
                    borderRadius: '12px',
                    padding: '32px',
                    maxWidth: '400px',
                    width: '90%',
                    maxHeight: '90vh',
                    overflowY: 'auto',
                    textAlign: 'center'
                  }}>
                    <div style={{
                      width: '64px',
                      height: '64px',
                      backgroundColor: '#10b981',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      margin: '0 auto 20px'
                    }}>
                      <svg width="32" height="32" fill="white" viewBox="0 0 24 24">
                        <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      </svg>
                    </div>
                    
                    <h2 style={{margin: '0 0 16px', fontSize: '24px', fontWeight: 'bold', color: '#1f2937'}}>
                      Email Sent! 
                    </h2>
                    
                    <p style={{margin: '0 0 24px', fontSize: '16px', color: '#6b7280', lineHeight: '1.5'}}>
                      We've sent a confirmation email to your registered email address with all the details about your application and next steps.
                    </p>
                    
                    <div style={{
                      backgroundColor: '#f0f9ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: '8px',
                      padding: '16px',
                      marginBottom: '24px'
                    }}>
                      <p style={{margin: '0', fontSize: '14px', color: '#1e40af'}}>
                        <strong>Check your inbox for:</strong><br/>
                        • Application confirmation<br/>
                        • Interview timeline<br/>
                        • Contact information<br/>
                        • Next steps
                      </p>
                    </div>
                    
                    <button 
                      onClick={() => setShowEmailConfirmation(false)}
                      style={{
                        width: '100%',
                        padding: '12px 24px',
                        backgroundColor: '#3b82f6',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontSize: '16px',
                        fontWeight: '500'
                      }}
                    >
                      Got it!
                    </button>
                  </div>
                </div>
              )}

              {/* Feedback Popup */}
              {showFeedbackPopup && (
                <div data-dm-modal role="dialog" aria-modal="true" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 10000
                }}>
                  <div style={{
                    backgroundColor: 'white',
                    borderRadius: '12px',
                    padding: '24px',
                    maxWidth: '600px',
                    width: '90%',
                    maxHeight: '80vh',
                    overflow: 'auto'
                  }}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold', color: '#1f2937'}}>Feedback & Support Request</h2>
                      <button
                        onClick={() => {
                          setShowFeedbackPopup(false);
                          setFeedbackText('');
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          fontSize: '24px',
                          cursor: 'pointer',
                          color: '#6b7280'
                        }}
                      >
                        ×
                      </button>
                    </div>

                    {/* Animated Conversation Summary */}
                    <div style={{marginBottom: '20px'}}>
                      <h3 style={{fontSize: '16px', fontWeight: '600', color: '#374151', marginBottom: '12px'}}>
                        {isGeneratingSummary ? 'Generating Summary...' : 'Conversation Summary'}
                      </h3>
                      <div style={{
                        backgroundColor: '#f9fafb',
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        padding: '16px',
                        minHeight: '200px',
                        position: 'relative'
                      }}>
                        {isGeneratingSummary ? (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            color: '#6b7280',
                            fontSize: '14px'
                          }}>
                            <div style={{
                              width: '20px',
                              height: '20px',
                              border: '2px solid #e5e7eb',
                              borderTop: '2px solid #3b82f6',
                              borderRadius: '50%',
                              animation: 'spin 1s linear infinite'
                            }}></div>
                            <span>Analyzing summary...</span>
                          </div>
                        ) : (
                          <div style={{
                            fontSize: '14px',
                            lineHeight: '1.6',
                            color: '#374151',
                            whiteSpace: 'pre-line'
                          }}>
                            {conversationSummary.split('\n').map((line: string, index: number) => {
                              if (line.startsWith('📋')) {
                                return (
                                  <div key={index} style={{
                                    fontWeight: '700',
                                    color: '#1f2937',
                                    fontSize: '16px',
                                    marginBottom: '12px',
                                    borderBottom: '2px solid #e5e7eb',
                                    paddingBottom: '8px'
                                  }}>
                                    {line}
                                  </div>
                                );
                              } else if (line.includes(':') && !line.startsWith('•') && !line.startsWith('Key Points') && !line.startsWith('Status') && line.startsWith('Initial Query')) {
                                const [label, value] = line.split(':');
                                return (
                                  <div key={index} style={{
                                    marginBottom: '8px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '2px'
                                  }}>
                                    <span style={{
                                      fontWeight: '600',
                                      color: '#374151',
                                      fontSize: '13px'
                                    }}>
                                      {label}:
                                    </span>
                                    <span style={{
                                      color: '#6b7280',
                                      fontSize: '14px',
                                      marginLeft: '8px'
                                    }}>
                                      {value}
                                    </span>
                                  </div>
                                );
                              } else if (line.startsWith('Key Points') || line.startsWith('Status')) {
                                return (
                                  <div key={index} style={{
                                    fontWeight: '600',
                                    color: '#374151',
                                    marginTop: '12px',
                                    marginBottom: '6px',
                                    fontSize: '14px'
                                  }}>
                                    {line}
                                  </div>
                                );
                              } else if (line.startsWith('•')) {
                                return (
                                  <div key={index} style={{
                                    marginLeft: '16px',
                                    marginBottom: '4px',
                                    color: '#4b5563',
                                    fontSize: '13px'
                                  }}>
                                    {line}
                                  </div>
                                );
                              } else if (line.trim() === '') {
                                return <div key={index} style={{height: '8px'}}></div>;
                              } else {
                                return (
                                  <div key={index} style={{
                                    marginBottom: '4px',
                                    color: '#6b7280',
                                    fontSize: '13px'
                                  }}>
                                    {line}
                                  </div>
                                );
                              }
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Feedback Input */}
                    <div style={{marginBottom: '20px'}}>
                      <label style={{display: 'block', fontSize: '14px', fontWeight: '500', color: '#374151', marginBottom: '8px'}}>
                        Please tell us what wasn't resolved or what additional help you need:
                      </label>
                      <textarea
                        value={feedbackText}
                        onChange={(e) => setFeedbackText(e.target.value)}
                        placeholder="Describe your issue, what you expected, or what additional assistance you need..."
                        style={{
                          width: '100%',
                          minHeight: '100px',
                          padding: '12px',
                          border: '1px solid #d1d5db',
                          borderRadius: '8px',
                          fontSize: '14px',
                          resize: 'vertical',
                          fontFamily: 'inherit',
                          outline: 'none'
                        }}
                      />
                    </div>

                    {/* Submit Button */}
                    <div style={{display: 'flex', gap: '12px', justifyContent: 'flex-end'}}>
                      <button
                        onClick={() => {
                          setShowFeedbackPopup(false);
                          setFeedbackText('');
                        }}
                        style={{
                          padding: '10px 20px',
                          backgroundColor: '#6b7280',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '14px',
                          fontWeight: '500'
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleFeedbackSubmit}
                        disabled={!feedbackText.trim()}
                        style={{
                          padding: '10px 20px',
                          backgroundColor: feedbackText.trim() ? '#3b82f6' : '#9ca3af',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: feedbackText.trim() ? 'pointer' : 'not-allowed',
                          fontSize: '14px',
                          fontWeight: '500'
                        }}
                      >
                        Submit & Create Ticket
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Ticket Confirmation Popup */}
              {showTicketConfirmation && (
                <div data-dm-modal role="dialog" aria-modal="true" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 10000
                }}>
                  <div style={{
                    backgroundColor: 'white',
                    borderRadius: '12px',
                    padding: '32px',
                    maxWidth: '450px',
                    width: '90%',
                    maxHeight: '90vh',
                    overflowY: 'auto',
                    textAlign: 'center'
                  }}>
                    <div style={{
                      width: '64px',
                      height: '64px',
                      backgroundColor: '#f59e0b',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      margin: '0 auto 20px'
                    }}>
                      <svg width="32" height="32" fill="white" viewBox="0 0 24 24">
                        <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      </svg>
                    </div>

                    <h2 style={{margin: '0 0 16px', fontSize: '24px', fontWeight: 'bold', color: '#1f2937'}}>
                      Support Ticket Created! 
                    </h2>

                    <p style={{margin: '0 0 24px', fontSize: '16px', color: '#6b7280', lineHeight: '1.5'}}>
                      Your support ticket has been successfully created. Our backend team will reach out to you shortly to provide additional assistance.
                    </p>

                    <div style={{
                      backgroundColor: '#fef3c7',
                      border: '1px solid #f59e0b',
                      borderRadius: '8px',
                      padding: '16px',
                      marginBottom: '24px'
                    }}>
                      <p style={{margin: '0', fontSize: '14px', color: '#92400e'}}>
                        <strong>Your Reference Ticket ID:</strong><br/>
                        <span style={{fontSize: '18px', fontWeight: 'bold', color: '#1f2937'}}>{generatedTicketId}</span>
                      </p>
                    </div>

                    <p role="status" style={{margin: '-8px 0 16px', fontSize: '13px', color: '#6b7280'}}>
                      {STORAGE_LABEL[tickets.find(t => t.id === generatedTicketId)?.storage ?? 'local']}
                      {tickets.find(t => t.id === generatedTicketId)?.storage === 'local' && ' — keep the ID above; track it under "My tickets".'}
                    </p>

                    <div style={{
                      backgroundColor: '#f0f9ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: '8px',
                      padding: '16px',
                      marginBottom: '24px'
                    }}>
                      <p style={{margin: '0', fontSize: '14px', color: '#1e40af'}}>
                        <strong>What happens next:</strong><br/>
                        • Our team will review your query<br/>
                        • You'll receive a response within 24 hours<br/>
                        • Keep this ticket ID for reference<br/>
                        • Contact us directly using this ID if needed
                      </p>
                    </div>

                    <button
                      onClick={() => setShowTicketConfirmation(false)}
                      style={{
                        width: '100%',
                        padding: '12px 24px',
                        backgroundColor: '#f59e0b',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontSize: '16px',
                        fontWeight: '500'
                      }}
                    >
                      Understood!
                    </button>
                  </div>
                </div>
              )}

              {/* Open roles modal */}
              {showRoles && (
                <div data-dm-modal role="dialog" aria-modal="true" aria-label="Open roles" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
                }}>
                  <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Open roles</h2>
                      <button aria-label="Close" onClick={() => setShowRoles(false)} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
                    </div>
                    <div style={{display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px'}}>
                      {['All', ...jobDepartments(jobRoles)].map((d) => (
                        <button
                          key={d}
                          aria-pressed={roleDept === d}
                          onClick={() => setRoleDept(d)}
                          style={{padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', border: '1px solid #c7d2fe', backgroundColor: roleDept === d ? '#4f46e5' : 'white', color: roleDept === d ? 'white' : '#4f46e5'}}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                    {filterJobs(jobRoles, roleDept).length === 0 ? (
                      <p role="status" style={{color: '#64748b', fontSize: '14px'}}>No open roles in this department right now.</p>
                    ) : filterJobs(jobRoles, roleDept).map((job) => (
                      <div key={job.id} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px'}}>
                        <div style={{fontWeight: 700, fontSize: '15px'}}>{job.title} <span style={{fontWeight: 500, fontSize: '12px', color: '#64748b'}}>· {job.department}</span></div>
                        <div style={{fontSize: '13px', color: '#475569', margin: '4px 0'}}>{job.description}</div>
                        <div style={{fontSize: '12px', color: '#64748b', marginBottom: '6px'}}>🕑 {job.experience} · 📍 {job.location}</div>
                        <div style={{display: 'flex', flexWrap: 'wrap', gap: '4px'}}>
                          {job.requirements.map((r) => (
                            <span key={r} style={{fontSize: '11px', padding: '2px 8px', borderRadius: '999px', backgroundColor: '#eef2ff', color: '#4338ca'}}>{r}</span>
                          ))}
                        </div>
                        <button
                          onClick={() => openApply(job)}
                          style={{marginTop: '10px', padding: '6px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600}}
                        >
                          {applications.some(a => a.jobId === job.id) ? 'Apply again' : 'Apply'}
                        </button>
                      </div>
                    ))}
                    <button
                      onClick={() => { setShowRoles(false); setResumeError(''); setShowResumeUpload(true); }}
                      style={{width: '100%', padding: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}
                    >
                      Check my fit — upload resume
                    </button>
                  </div>
                </div>
              )}

              {/* Help topics modal */}
              {showTopics && (() => {
                const topics = filterHelpTopics(employeeHelpFAQs, topicCat, topicQuery);
                return (
                <div data-dm-modal role="dialog" aria-modal="true" aria-label="Help topics" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
                }}>
                  <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Help topics</h2>
                      <button aria-label="Close" onClick={() => setShowTopics(false)} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
                    </div>
                    <input
                      type="search"
                      aria-label="Search help topics"
                      placeholder="Search topics…"
                      value={topicQuery}
                      onChange={e => setTopicQuery(e.target.value)}
                      style={{width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginBottom: '10px'}}
                    />
                    <div style={{display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px'}}>
                      {['All', ...helpCategories(employeeHelpFAQs)].map((c) => (
                        <button
                          key={c}
                          aria-pressed={topicCat === c}
                          onClick={() => setTopicCat(c)}
                          style={{padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', border: '1px solid #c7d2fe', backgroundColor: topicCat === c ? '#4f46e5' : 'white', color: topicCat === c ? 'white' : '#4f46e5'}}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <div role="status" style={{fontSize: '12px', color: '#64748b', marginBottom: '8px'}}>{topics.length} {topics.length === 1 ? 'topic' : 'topics'}</div>
                    {topics.length === 0 ? (
                      <p style={{color: '#64748b', fontSize: '14px'}}>
                        No topics match “{topicQuery.trim()}”.{' '}
                        <button onClick={() => { setTopicQuery(''); setTopicCat('All'); }} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '14px'}}>Clear filters</button>
                      </p>
                    ) : topics.map((f) => {
                      const open = topicOpen === f.question;
                      return (
                        <div key={f.question} style={{border: '1px solid #e5e7eb', borderRadius: '10px', marginBottom: '8px'}}>
                          <button
                            aria-expanded={open}
                            onClick={() => setTopicOpen(open ? null : f.question)}
                            style={{width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '14px', fontWeight: 600, color: '#1e293b', display: 'flex', justifyContent: 'space-between', gap: '8px'}}
                          >
                            <span>{f.question} <span style={{fontWeight: 500, fontSize: '11px', color: '#64748b'}}>· {f.source || 'General'}</span></span>
                            <span aria-hidden="true">{open ? '−' : '+'}</span>
                          </button>
                          {open && (
                            <div style={{padding: '0 14px 12px'}}>
                              <div style={{fontSize: '13px', color: '#475569', marginBottom: '8px'}}>{f.answer}</div>
                              <button
                                onClick={() => { setShowTopics(false); handleSendMessage(f.question); }}
                                style={{padding: '6px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600}}
                              >
                                Ask in chat
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                );
              })()}

              {/* Leave balance modal */}
              {showLeave && (
                <div data-dm-modal role="dialog" aria-modal="true" aria-label="Leave balance calculator" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
                }}>
                  <form noValidate onSubmit={e => {
                    e.preventDefault();
                    const errs = validateLeaveForm(leaveForm);
                    setLeaveErrors(errs);
                    setLeaveResult(Object.keys(errs).length ? null : calculateLeave(leaveForm));
                  }} style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Leave balance calculator</h2>
                      <button type="button" aria-label="Close" onClick={() => setShowLeave(false)} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
                    </div>
                    <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Enter your yearly allotment and days taken (see the HR portal), plus days you plan to take. Blank counts as 0.</p>
                    {LEAVE_TYPES.map(t => (
                      <fieldset key={t.key} style={{border: '1px solid #e5e7eb', borderRadius: '10px', margin: '0 0 10px', padding: '8px 12px 10px'}}>
                        <legend style={{fontSize: '13px', fontWeight: 700, color: '#1e293b', padding: '0 4px'}}>{t.label}</legend>
                        <div style={{display: 'flex', gap: '8px'}}>
                          {([['allotted', 'Allotted'], ['taken', 'Taken'], ['planned', 'Planning']] as [LeaveField, string][]).map(([f, label]) => {
                            const err = leaveErrors[`${t.key}.${f}`];
                            return (
                              <label key={f} style={{flex: 1, minWidth: 0, fontSize: '12px', fontWeight: 600, color: '#374151'}}>
                                {label}
                                <input type="text" inputMode="decimal" value={leaveForm[t.key][f]} aria-invalid={!!err}
                                  onChange={e => { const v = e.target.value; setLeaveForm(prev => ({ ...prev, [t.key]: { ...prev[t.key], [f]: v } })); setLeaveResult(null); }}
                                  style={{width: '100%', padding: '7px 8px', border: '1px solid', borderColor: err ? '#dc2626' : '#d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'}}/>
                                {err && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{err}</span>}
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    ))}
                    <div style={{display: 'flex', gap: '8px', marginBottom: '4px'}}>
                      <button type="submit" style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Calculate</button>
                      <button type="button" onClick={() => { setLeaveForm(emptyLeaveForm()); setLeaveErrors({}); setLeaveResult(null); }} style={{padding: '8px 18px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Reset</button>
                    </div>
                    <div role="status">
                      {leaveResult && leaveResult.length === 0 && (
                        <p style={{fontSize: '13px', color: '#64748b'}}>Fill in at least one leave type to see your balance.</p>
                      )}
                      {leaveResult && leaveResult.length > 0 && (
                        <div style={{marginTop: '12px'}}>
                          {leaveResult.map(r => (
                            <div key={r.key} style={{backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', marginBottom: '8px', fontSize: '13px', color: '#334155'}}>
                              <div style={{fontWeight: 700, color: '#1e293b'}}>{r.label}: {r.afterPlan} {r.afterPlan === 1 ? 'day' : 'days'} left</div>
                              <div>Balance before your plan: {r.remaining} days.</div>
                              {r.lwp > 0 && <div style={{color: '#b45309', fontWeight: 600}}>⚠️ {r.lwp} {r.lwp === 1 ? 'day' : 'days'} would be Leave Without Pay, adjusted in that month's salary.</div>}
                              {r.carryForward > 0 && <div>Carries into next year: {r.carryForward} days (max 30).</div>}
                              {r.lapses > 0 && <div>Lapses at year end: {r.lapses} {r.lapses === 1 ? 'day' : 'days'}.</div>}
                            </div>
                          ))}
                          <button type="button" onClick={() => { setShowLeave(false); handleSendMessage('What if I take more leave than my balance?'); }} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '13px'}}>Ask in chat about leave beyond balance</button>
                        </div>
                      )}
                    </div>
                  </form>
                </div>
              )}

              {/* Apply modal */}
              {applyJob && (
                <div data-dm-modal role="dialog" aria-modal="true" aria-label={`Apply for ${applyJob.title}`} className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
                }}>
                  <form noValidate onSubmit={e => { e.preventDefault(); submitApplication(); }} style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '440px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
                    <h2 style={{margin: '0 0 4px', fontSize: '20px', fontWeight: 'bold'}}>Apply: {applyJob.title}</h2>
                    <p style={{margin: '0 0 16px', fontSize: '13px', color: '#64748b'}}>{applyJob.department} · {applyJob.location}</p>
                    <label style={{display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600, color: '#374151'}}>
                      Full name
                      <input type="text" value={appForm.name} onChange={e => setAppForm({ ...appForm, name: e.target.value })} aria-invalid={!!appErrors.name} autoComplete="name"
                        style={{width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '4px', borderColor: appErrors.name ? '#dc2626' : '#d1d5db'}}/>
                      {appErrors.name && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '12px', fontWeight: 500, marginTop: '4px'}}>{appErrors.name}</span>}
                    </label>
                    <label style={{display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600, color: '#374151'}}>
                      Email
                      <input type="email" value={appForm.email} onChange={e => setAppForm({ ...appForm, email: e.target.value })} aria-invalid={!!appErrors.email} autoComplete="email"
                        style={{width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '4px', borderColor: appErrors.email ? '#dc2626' : '#d1d5db'}}/>
                      {appErrors.email && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '12px', fontWeight: 500, marginTop: '4px'}}>{appErrors.email}</span>}
                    </label>
                    <label style={{display: 'block', marginBottom: '12px', fontSize: '13px', fontWeight: 600, color: '#374151'}}>
                      Phone (optional)
                      <input type="tel" value={appForm.phone} onChange={e => setAppForm({ ...appForm, phone: e.target.value })} aria-invalid={!!appErrors.phone} autoComplete="tel"
                        style={{width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '4px', borderColor: appErrors.phone ? '#dc2626' : '#d1d5db'}}/>
                      {appErrors.phone && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '12px', fontWeight: 500, marginTop: '4px'}}>{appErrors.phone}</span>}
                    </label>
                    <label style={{display: 'block', marginBottom: '16px', fontSize: '13px', fontWeight: 600, color: '#374151'}}>
                      Note to HR (optional)
                      <textarea rows={3} value={appForm.note} onChange={e => setAppForm({ ...appForm, note: e.target.value })} aria-invalid={!!appErrors.note}
                        style={{width: '100%', padding: '8px 10px', border: `1px solid ${appErrors.note ? '#dc2626' : '#d1d5db'}`, borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '4px', resize: 'vertical', fontFamily: 'inherit'}}/>
                      <span style={{display: 'block', fontSize: '12px', fontWeight: 400, color: appForm.note.length > MAX_NOTE_LENGTH ? '#dc2626' : '#64748b', marginTop: '2px'}}>{appForm.note.length}/{MAX_NOTE_LENGTH}</span>
                      {appErrors.note && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '12px', fontWeight: 500}}>{appErrors.note}</span>}
                    </label>
                    <div style={{display: 'flex', gap: '10px'}}>
                      <button type="button" onClick={() => { setApplyJob(null); setShowRoles(true); }} style={{flex: 1, padding: '10px', backgroundColor: 'white', color: '#374151', border: '1px solid #d1d5db', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Back</button>
                      <button type="submit" style={{flex: 1, padding: '10px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Submit application</button>
                    </div>
                  </form>
                </div>
              )}

              {/* My applications modal */}
              {showApps && (
                <div data-dm-modal role="dialog" aria-modal="true" aria-label="My applications" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
                }}>
                  <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>My applications</h2>
                      <button aria-label="Close" onClick={() => setShowApps(false)} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
                    </div>
                    {applications.length === 0 ? (
                      <p role="status" style={{color: '#64748b', fontSize: '14px'}}>You have no applications yet. Browse open roles to apply.</p>
                    ) : applications.map((a) => (
                      <div key={a.ref} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px'}}>
                        <div style={{fontWeight: 700, fontSize: '15px'}}>{a.jobTitle}</div>
                        <div style={{fontSize: '12px', color: '#64748b', margin: '2px 0 8px'}}>{a.ref} · Submitted {new Date(a.appliedAt).toLocaleDateString()}</div>
                        <ol aria-label={`Status: ${APPLICATION_STAGES[applicationStage(a.appliedAt)]} (demo)`} style={{display: 'flex', gap: '6px', listStyle: 'none', padding: 0, margin: '0 0 4px', fontSize: '12px', flexWrap: 'wrap'}}>
                          {APPLICATION_STAGES.map((stage, i) => {
                            const cur = applicationStage(a.appliedAt);
                            return <li key={stage} aria-current={i === cur ? 'step' : undefined} style={{padding: '2px 8px', borderRadius: '999px', fontWeight: i === cur ? 700 : 400, backgroundColor: i < cur ? '#dcfce7' : i === cur ? '#e0e7ff' : '#f1f5f9', color: i < cur ? '#166534' : i === cur ? '#3730a3' : '#94a3b8'}}>{i < cur ? '✓ ' : ''}{stage}</li>;
                          })}
                        </ol>
                        <div style={{fontSize: '11px', color: '#94a3b8', marginBottom: '6px'}}>Demo status simulated from the date. No real review happens in this app.</div>
                        <div style={{fontSize: '13px', color: '#475569', marginBottom: '8px'}}>{a.name} · {a.email}</div>
                        {withdrawRef === a.ref ? (
                          <div style={{display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px'}}>
                            <span>Withdraw this application?</span>
                            <button onClick={() => handleWithdraw(a.ref)} style={{padding: '4px 10px', backgroundColor: '#dc2626', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Yes, withdraw</button>
                            <button onClick={() => setWithdrawRef(null)} style={{padding: '4px 10px', backgroundColor: 'white', color: '#374151', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer', fontSize: '12px'}}>Keep</button>
                          </div>
                        ) : (
                          <button onClick={() => setWithdrawRef(a.ref)} style={{padding: '4px 10px', backgroundColor: 'white', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Withdraw</button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat history modal */}
              {showHistory && (
                <div data-dm-modal role="dialog" aria-modal="true" aria-label="Chat history" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
                }}>
                  <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Chat history</h2>
                      <button aria-label="Close" onClick={() => { setShowHistory(false); setDeleteHistoryId(null); setRenameId(null); setHistoryQuery(''); }} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
                    </div>
                    {history.length === 0 ? (
                      <p role="status" style={{color: '#64748b', fontSize: '14px'}}>No earlier chats. When you start a new chat or switch assistant, the current one is kept here.</p>
                    ) : (
                      <>
                        <p style={{margin: '0 0 12px', fontSize: '12px', color: '#64748b'}}>Saved on this device only. Pinned chats stay; of the rest, the newest {history.length >= 20 ? '20' : 'few'} are kept.</p>
                        <input
                          type="search"
                          aria-label="Search saved chats"
                          placeholder="Search saved chats…"
                          value={historyQuery}
                          onChange={(ev) => setHistoryQuery(ev.target.value)}
                          style={{width: '100%', boxSizing: 'border-box', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px', marginBottom: '12px'}}
                        />
                        {visibleHistory.length === 0 && (
                          <p role="status" style={{color: '#64748b', fontSize: '14px'}}>No saved chats match "{historyQuery.trim()}".</p>
                        )}
                        {visibleHistory.map((e) => (
                          <div key={e.id} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px'}}>
                            {renameId === e.id ? (
                              <form
                                onSubmit={(ev) => { ev.preventDefault(); setHistory(h => renameEntry(h, e.id, renameText)); setRenameId(null); }}
                                style={{display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap'}}
                              >
                                <input
                                  autoFocus
                                  aria-label="Chat name"
                                  maxLength={MAX_NAME}
                                  placeholder="Name this chat (blank = first question)"
                                  value={renameText}
                                  onChange={(ev) => setRenameText(ev.target.value)}
                                  onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); ev.nativeEvent.stopImmediatePropagation(); setRenameId(null); } }}
                                  style={{flex: '1 1 160px', minWidth: 0, padding: '5px 8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px'}}
                                />
                                <button type="submit" style={{padding: '4px 10px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Save name</button>
                                <button type="button" onClick={() => setRenameId(null)} style={{padding: '4px 10px', backgroundColor: 'white', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Cancel</button>
                              </form>
                            ) : (
                              <div style={{fontWeight: 600, fontSize: '14px', color: '#1f2937', overflowWrap: 'anywhere'}}>{e.pinned && <span aria-label="Pinned" title="Pinned">📌 </span>}{entryTitle(e)}</div>
                            )}
                            <div style={{fontSize: '12px', color: '#64748b', margin: '2px 0 8px'}}>
                              {e.mode === 'recruitment' ? 'Recruitment' : 'Employee help'} · {e.messages.length} messages · {new Date(e.savedAt).toLocaleString()}
                            </div>
                            {deleteHistoryId === e.id ? (
                              <div style={{display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap'}}>
                                <span style={{fontSize: '12px', color: '#b91c1c'}}>Delete this chat?</span>
                                <button onClick={() => { setHistory(h => removeEntry(h, e.id)); setDeleteHistoryId(null); }} style={{padding: '4px 10px', backgroundColor: '#dc2626', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Yes, delete</button>
                                <button onClick={() => setDeleteHistoryId(null)} style={{padding: '4px 10px', backgroundColor: 'white', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Keep</button>
                              </div>
                            ) : (
                              <div style={{display: 'flex', gap: '8px'}}>
                                <button onClick={() => openHistoryEntry(e)} style={{padding: '4px 12px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Open</button>
                                <button
                                  onClick={() => setHistory(h => togglePin(h, e.id))}
                                  disabled={!e.pinned && history.filter(x => x.pinned).length >= MAX_PINNED}
                                  title={!e.pinned && history.filter(x => x.pinned).length >= MAX_PINNED ? `You can pin up to ${MAX_PINNED} chats` : undefined}
                                  aria-label={e.pinned ? `Unpin ${entryTitle(e)}` : `Pin ${entryTitle(e)}`}
                                  style={{padding: '4px 10px', backgroundColor: 'white', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}
                                >{e.pinned ? 'Unpin' : 'Pin'}</button>
                                <button onClick={() => { setRenameId(e.id); setRenameText(e.name ?? ''); }} aria-label={`Rename ${entryTitle(e)}`} style={{padding: '4px 10px', backgroundColor: 'white', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Rename</button>
                                <button onClick={() => setDeleteHistoryId(e.id)} style={{padding: '4px 10px', backgroundColor: 'white', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Delete</button>
                              </div>
                            )}
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* My tickets modal */}
              {showTickets && (
                <div data-dm-modal role="dialog" aria-modal="true" aria-label="My tickets" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
                }}>
                  <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>My tickets</h2>
                      <button aria-label="Close" onClick={() => setShowTickets(false)} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
                    </div>
                    {tickets.length === 0 ? (
                      <p role="status" style={{color: '#64748b', fontSize: '14px'}}>No tickets yet. If an answer doesn't help, choose "No" and we'll create one.</p>
                    ) : tickets.map((t) => (
                      <div key={t.id} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px'}}>
                        <div style={{display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center'}}>
                          <span style={{fontWeight: 700, fontSize: '14px'}}>{t.id}</span>
                          <span style={{fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '999px', backgroundColor: t.storage === 'saved' ? '#dcfce7' : '#fef3c7', color: t.storage === 'saved' ? '#166534' : '#92400e'}}>{STORAGE_LABEL[t.storage]}</span>
                        </div>
                        <div style={{fontSize: '12px', color: '#64748b', margin: '2px 0 8px'}}>
                          {new Date(t.createdAt).toLocaleString()} · {t.mode === 'recruitment' ? 'Recruitment' : 'Employee help'}
                        </div>
                        {t.summary && <div style={{fontSize: '13px', color: '#475569', marginBottom: '4px'}}><strong>Asked:</strong> {t.summary.length > 120 ? t.summary.slice(0, 120) + '…' : t.summary}</div>}
                        {t.feedback && <div style={{fontSize: '13px', color: '#475569', marginBottom: '8px'}}><strong>Your note:</strong> {t.feedback.length > 160 ? t.feedback.slice(0, 160) + '…' : t.feedback}</div>}
                        <button onClick={() => setTickets(prev => removeTicket(prev, t.id))} style={{padding: '4px 10px', backgroundColor: 'white', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Remove from this list</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Mode Settings Modal */}
              {showSettings && (
                <div data-dm-modal role="dialog" aria-modal="true" className={dark ? 'dm-dark-modal' : undefined} style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 10000
                }}>
                  <div style={{
                    backgroundColor: 'white',
                    borderRadius: '12px',
                    padding: '24px',
                    maxWidth: '480px',
                    width: '90%',
                    maxHeight: '85vh',
                    overflow: 'auto'
                  }}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'}}>
                      <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold', color: '#1f2937'}}>⚡ AI Mode Settings</h2>
                      <button
                        onClick={() => setShowSettings(false)}
                        style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}
                      >
                        ×
                      </button>
                    </div>

                    <p style={{fontSize: '14px', color: '#6b7280', lineHeight: '1.5', margin: '0 0 16px'}}>
                      Add your own API key to enable AI-powered answers grounded in the built-in
                      knowledge base. <strong>Google Gemini has a free tier</strong> — pick it for a
                      zero-cost setup. Without a key, the assistant runs on the free rule-based engine.
                    </p>

                    <div style={{
                      backgroundColor: '#f0f9ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: '8px',
                      padding: '12px',
                      marginBottom: '16px',
                      fontSize: '13px',
                      color: '#1e40af'
                    }}>
                      🔒 Your key is stored only in <strong>this browser</strong> (localStorage) and is
                      sent only to the provider you choose — never to any other server.
                    </div>

                    <label style={{display: 'block', fontSize: '14px', fontWeight: '500', color: '#374151', marginBottom: '6px'}}>
                      Provider
                    </label>
                    <select
                      value={providerInput}
                      onChange={(e) => handleProviderChange(e.target.value as Provider)}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        border: '1px solid #d1d5db',
                        borderRadius: '8px',
                        fontSize: '14px',
                        outline: 'none',
                        marginBottom: '16px',
                        backgroundColor: 'white',
                        boxSizing: 'border-box'
                      }}
                    >
                      {PROVIDERS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>

                    <label style={{display: 'flex', justifyContent: 'space-between', fontSize: '14px', fontWeight: '500', color: '#374151', marginBottom: '6px'}}>
                      <span>API key</span>
                      <a href={providerMeta(providerInput).keyUrl} target="_blank" rel="noreferrer" style={{fontSize: '12px', color: '#4f46e5', fontWeight: 600, textDecoration: 'none'}}>
                        Get a key ↗
                      </a>
                    </label>
                    <input
                      type="password"
                      value={apiKeyInput}
                      onChange={(e) => { setApiKeyInput(e.target.value); setKeyTest('idle'); }}
                      placeholder={providerMeta(providerInput).keyHint}
                      autoComplete="off"
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        border: '1px solid #d1d5db',
                        borderRadius: '8px',
                        fontSize: '14px',
                        outline: 'none',
                        marginBottom: '16px',
                        boxSizing: 'border-box'
                      }}
                    />

                    <label style={{display: 'block', fontSize: '14px', fontWeight: '500', color: '#374151', marginBottom: '6px'}}>
                      Model
                    </label>
                    <select
                      value={modelInput}
                      onChange={(e) => setModelInput(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        border: '1px solid #d1d5db',
                        borderRadius: '8px',
                        fontSize: '14px',
                        outline: 'none',
                        marginBottom: '16px',
                        backgroundColor: 'white',
                        boxSizing: 'border-box'
                      }}
                    >
                      {providerMeta(providerInput).models.map((m) => (
                        <option key={m.id} value={m.id}>{m.label}</option>
                      ))}
                    </select>

                    <div style={{display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', flexWrap: 'wrap'}}>
                      <button
                        onClick={handleTestKey}
                        disabled={keyTest === 'testing' || !apiKeyInput.trim()}
                        style={{
                          padding: '8px 14px',
                          backgroundColor: 'white',
                          color: '#4f46e5',
                          border: '1px solid #c7d2fe',
                          borderRadius: '8px',
                          cursor: keyTest === 'testing' || !apiKeyInput.trim() ? 'not-allowed' : 'pointer',
                          opacity: !apiKeyInput.trim() ? 0.5 : 1,
                          fontSize: '13px',
                          fontWeight: '500'
                        }}
                      >
                        {keyTest === 'testing' ? 'Testing…' : 'Test key'}
                      </button>
                      {typeof keyTest === 'object' && (
                        <span role="status" style={{fontSize: '13px', color: keyTest.ok ? '#059669' : '#dc2626'}}>{keyTest.msg}</span>
                      )}
                    </div>

                    <p style={{fontSize: '13px', color: aiEnabled ? '#059669' : '#6b7280', margin: '0 0 20px'}}>
                      {aiEnabled ? '⚡ AI mode is currently ON' : '💤 AI mode is currently OFF — using the rule-based engine'}
                    </p>

                    <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
                      {aiEnabled && (
                        <button
                          onClick={handleClearApiKey}
                          style={{
                            padding: '10px 16px',
                            backgroundColor: '#ef4444',
                            color: 'white',
                            border: 'none',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            fontSize: '14px',
                            fontWeight: '500',
                            marginRight: 'auto'
                          }}
                        >
                          Remove key
                        </button>
                      )}
                      <button
                        onClick={() => setShowSettings(false)}
                        style={{
                          padding: '10px 16px',
                          backgroundColor: '#6b7280',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '14px',
                          fontWeight: '500'
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSettingsSave}
                        style={{
                          padding: '10px 16px',
                          backgroundColor: '#3b82f6',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '14px',
                          fontWeight: '500'
                        }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          } />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
