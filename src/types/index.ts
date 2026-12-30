export type ChatMode = 'recruitment' | 'employee-help';

export interface Message {
  id: string;
  content: string;
  sender: 'user' | 'bot';
  timestamp: Date;
  isSatisfactionCheck?: boolean;
  mode?: ChatMode;
  /** Knowledge-base entries an AI answer was grounded in (for expandable citations) */
  citations?: FAQ[];
  /** Set on a built-in fallback answer after a transient AI failure: the question to re-ask with "Try AI again" */
  retryText?: string;
  /** Set on a quick-add confirmation: key of the in-memory undo action (not saved with the chat) */
  undoId?: string;
}

export interface JobRole {
  id: string;
  title: string;
  department: string;
  requirements: string[];
  description: string;
  experience: string;
  location: string;
}

export interface FAQ {
  question: string;
  answer: string;
  source?: string;
  /** Extra terms that should match this FAQ but don't appear in the question text */
  keywords?: string[];
}
