import { Bot, ChevronRight, Send, Sparkles, User, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FormattedMarkdown } from '../components/FormattedMarkdown';
import { useApp } from '../context/AppContext';
import { showToast } from '../utils/toast';
import './AIQueryAssistant.css';

const EMPTY_MESSAGES = [];

const SUGGESTED_QUESTIONS = [
  'What is my GST filing status?',
  'Show me my compliance health',
  'Compare SIDBI and HDFC loans for my profile',
  'When was my last scheme scan?',
  'What loans are available for me?',
  'Are there any overdue alerts?',
  'Which government schemes match my profile?',
  'Explain EPF requirements',
  'What documents should I upload?',
  'What is TDS for my company?',
];

export function AIQueryAssistant() {
  const { data, askAssistant } = useApp();
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [llmBackend, setLlmBackend] = useState(null);
  const [healthOpenAi, setHealthOpenAi] = useState(null);
  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);
  const messages = data?.assistantHistory || EMPTY_MESSAGES;

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!cancelled && payload) {
          if (payload.assistantLlm) {
            setLlmBackend(payload.assistantLlm);
          }
          if (payload.openai) {
            setHealthOpenAi(payload.openai);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages, isTyping]);

  async function handleSend(questionOverride) {
    const question = (questionOverride || input).trim();
    if (!question || isSending) return;
    setInput('');
    setIsSending(true);
    setIsTyping(true);

    try {
      const res = await askAssistant(question);
      if (res?.assistantSource === 'rules' && res?.assistantHint) {
        showToast('AI provider unavailable — answered using your workspace data.');
      }
    } catch (error) {
      showToast(error.message);
    } finally {
      setIsTyping(false);
      setIsSending(false);
      inputRef.current?.focus();
    }
  }

  function handleSuggestion(q) {
    handleSend(q);
  }

  return (
    <div className="ai-container">
      <div className="ai-header">
        <div className="ai-header-content">
          <div className="icon-wrapper bg-primary-light text-primary">
            <Sparkles size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold">Compliance assistant</h1>
            <p className="text-sm text-secondary">
              Responses use <strong>your live workspace</strong> — profile, compliances, alerts, lending programmes,
              government programmes, and document vault metadata — as the source of truth.
              {healthOpenAi?.disabled ? (
                <>
                  {' '}
                  Cloud AI is disabled (<code className="ai-inline-code">OPENAI_DISABLE=1</code>). Answers use the
                  built-in CompliAssist model only.
                </>
              ) : llmBackend === 'openai' ? (
                <>
                  {' '}
                  <strong>OpenAI</strong> augments answers when available. If the provider is unreachable, CompliAssist
                  continues with the same workspace data automatically.
                </>
              ) : (
                <>
                  {' '}
                  Add <code className="ai-inline-code">OPENAI_API_KEY</code> to enable cloud AI; until then all answers
                  use the built-in model. Quota or billing issues on the provider side do not block access to your data.
                </>
              )}
            </p>
          </div>
        </div>
        <div className="ai-status-badge">
          <span className="status-dot"></span>
          {healthOpenAi?.disabled
            ? 'Built-in only'
            : llmBackend === 'openai'
              ? 'AI connected'
              : 'Built-in'}
        </div>
      </div>

      {messages.length <= 1 && (
        <div className="suggestions-panel">
          <p className="suggestions-label">
            <ChevronRight size={14} /> Suggested questions
          </p>
          <div className="suggestions-grid">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                className="suggestion-chip"
                onClick={() => handleSuggestion(q)}
                disabled={isSending}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="chat-area card">
        <div className="messages-container" ref={messagesContainerRef}>
          {messages.map((message) => (
            <div
              key={message.id}
              className={`message-wrapper ${message.role === 'assistant' ? 'bot' : 'user'}`}
            >
              <div className="message-avatar">
                {message.role === 'assistant' ? <Bot size={20} /> : <User size={20} />}
              </div>
              <div className={`message-bubble ${message.role === 'assistant' ? 'bot' : 'user'}`}>
                {message.role === 'assistant' ? (
                  <FormattedMarkdown text={message.text} className="message-text" />
                ) : (
                  message.text
                )}
              </div>
            </div>
          ))}

          {isTyping && (
            <div className="message-wrapper bot">
              <div className="message-avatar">
                <Bot size={20} />
              </div>
              <div className="message-bubble bot typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          )}
        </div>

        <div className="input-area">
          {input && (
            <button className="clear-input" onClick={() => setInput('')} title="Clear">
              <X size={14} />
            </button>
          )}
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask about GST, loans, EPF, schemes..."
            className="chat-input"
            disabled={isSending}
          />
          <button className="btn-primary" onClick={() => handleSend()} disabled={isSending || !input.trim()}>
            <Send size={18} />
            {isSending ? 'Sending...' : 'Ask'}
          </button>
        </div>
      </div>

      {messages.length > 1 && (
        <div className="quick-suggestions-row">
          {SUGGESTED_QUESTIONS.slice(0, 4).map((q) => (
            <button
              key={q}
              className="suggestion-chip small"
              onClick={() => handleSuggestion(q)}
              disabled={isSending}
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <p className="ai-disclaimer">
        <strong>Notice:</strong> Guidance is based on information stored in this workspace. It is not legal, tax, or
        regulated lending advice, does not query live government or bank systems, and does not replace your CA, CS, or
        relationship manager. Set <code className="ai-inline-code">OPENAI_DISABLE=1</code> if you require answers
        without calls to OpenAI.
      </p>
    </div>
  );
}
