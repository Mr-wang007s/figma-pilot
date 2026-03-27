import { useReducer, useCallback, useRef, useState, useEffect } from 'react';
import { sendChatMessage, cancelChatRequest, checkAgentHealth } from '../agent-manager';
import type { AgentSSEEvent, LayoutProblem } from '@vibe-design/shared';

// ── Types ──────────────────────────────────────────

export interface ChatMessageItem {
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  thinkingDuration?: number;
}

interface ToolCallItem {
  id: string;
  name: string;
  arguments: unknown;
  status: 'pending' | 'running' | 'success' | 'error';
  duration?: number;
  result?: string;
  error?: string;
  screenshotBase64?: string;
  afterMessageIndex: number; // which message this tool call follows
}

export interface ScreenshotItem {
  base64: string;
  nodeId: string;
  analysis?: string;
  afterMessageIndex: number;
}

export interface LayoutVerifyItem {
  problems: LayoutProblem[];
  analysis?: string;
  afterMessageIndex: number;
}

interface ChatState {
  messages: ChatMessageItem[];
  toolCalls: ToolCallItem[];
  screenshots: ScreenshotItem[];
  layoutVerifications: LayoutVerifyItem[];
  isStreaming: boolean;
  isGatheringContext: boolean;
  conversationId: string | null;
  turnInfo: { current: number; max: number } | null;
  // Thinking state
  thinkingContent: string;
  isThinking: boolean;
  thinkingStartTime: number | null;
}

type ChatAction =
  | { type: 'ADD_USER_MESSAGE'; content: string }
  | { type: 'START_STREAMING' }
  | { type: 'STOP_STREAMING' }
  | { type: 'APPEND_TOKEN'; content: string }
  | { type: 'ADD_TOOL_CALL'; id: string; name: string; arguments: unknown }
  | { type: 'UPDATE_TOOL_CALL'; id: string; status: 'running' | 'success' | 'error'; duration?: number; result?: string; error?: string; screenshotBase64?: string }
  | { type: 'SET_CONVERSATION_ID'; id: string }
  | { type: 'SET_TURN_INFO'; current: number; max: number }
  | { type: 'SET_ERROR'; message: string }
  | { type: 'SET_CONTEXT_LOADING'; isLoading: boolean }
  | { type: 'ADD_SCREENSHOT'; base64: string; nodeId: string; analysis?: string }
  | { type: 'ADD_LAYOUT_VERIFY'; problems: LayoutProblem[]; analysis?: string }
  | { type: 'START_THINKING' }
  | { type: 'APPEND_THINKING'; content: string }
  | { type: 'STOP_THINKING' };

const initialState: ChatState = {
  messages: [],
  toolCalls: [],
  screenshots: [],
  layoutVerifications: [],
  isStreaming: false,
  isGatheringContext: false,
  conversationId: null,
  turnInfo: null,
  thinkingContent: '',
  isThinking: false,
  thinkingStartTime: null,
};

function reducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'ADD_USER_MESSAGE':
      return {
        ...state,
        messages: [...state.messages, { role: 'user', content: action.content }],
      };

    case 'START_STREAMING':
      return {
        ...state,
        isStreaming: true,
        // Add an empty assistant message that will be filled via APPEND_TOKEN
        messages: [...state.messages, { role: 'assistant', content: '' }],
      };

    case 'STOP_STREAMING':
      return { ...state, isStreaming: false, turnInfo: null };

    case 'APPEND_TOKEN': {
      const messages = [...state.messages];
      const last = messages[messages.length - 1];
      if (last?.role === 'assistant') {
        messages[messages.length - 1] = { ...last, content: last.content + action.content };
      }
      return { ...state, messages };
    }

    case 'ADD_TOOL_CALL':
      return {
        ...state,
        toolCalls: [
          ...state.toolCalls,
          {
            id: action.id,
            name: action.name,
            arguments: action.arguments,
            status: 'running',
            afterMessageIndex: state.messages.length - 1,
          },
        ],
      };

    case 'UPDATE_TOOL_CALL': {
      const toolCalls = state.toolCalls.map((tc) =>
        tc.id === action.id
          ? { ...tc, status: action.status, duration: action.duration, result: action.result, error: action.error, screenshotBase64: action.screenshotBase64 }
          : tc,
      );
      return { ...state, toolCalls };
    }

    case 'SET_CONVERSATION_ID':
      return { ...state, conversationId: action.id };

    case 'SET_TURN_INFO':
      return { ...state, turnInfo: { current: action.current, max: action.max } };

    case 'SET_ERROR': {
      // Append error as assistant message if streaming or modify last assistant message
      const messages = [...state.messages];
      const last = messages[messages.length - 1];
      if (last?.role === 'assistant') {
        const errorSuffix = last.content ? `\n\n⚠️ ${action.message}` : `⚠️ ${action.message}`;
        messages[messages.length - 1] = { ...last, content: last.content + errorSuffix };
      } else {
        messages.push({ role: 'assistant', content: `⚠️ ${action.message}` });
      }
      return { ...state, messages, isStreaming: false };
    }

    case 'SET_CONTEXT_LOADING':
      return { ...state, isGatheringContext: action.isLoading };

    case 'ADD_SCREENSHOT':
      return {
        ...state,
        screenshots: [
          ...state.screenshots,
          {
            base64: action.base64,
            nodeId: action.nodeId,
            analysis: action.analysis,
            afterMessageIndex: state.messages.length - 1,
          },
        ],
      };

    case 'ADD_LAYOUT_VERIFY':
      return {
        ...state,
        layoutVerifications: [
          ...state.layoutVerifications,
          {
            problems: action.problems,
            analysis: action.analysis,
            afterMessageIndex: state.messages.length - 1,
          },
        ],
      };

    case 'START_THINKING':
      return {
        ...state,
        isThinking: true,
        thinkingContent: '',
        thinkingStartTime: Date.now(),
      };

    case 'APPEND_THINKING': {
      // Auto-start thinking if not already active (first thinking delta)
      const shouldStart = !state.isThinking;
      return {
        ...state,
        isThinking: true,
        thinkingStartTime: shouldStart ? Date.now() : state.thinkingStartTime,
        thinkingContent: (shouldStart ? '' : state.thinkingContent) + action.content,
      };
    }

    case 'STOP_THINKING': {
      const duration = state.thinkingStartTime ? Date.now() - state.thinkingStartTime : undefined;
      // Associate thinking content with the current assistant message
      const messages = [...state.messages];
      const last = messages[messages.length - 1];
      if (last?.role === 'assistant') {
        messages[messages.length - 1] = {
          ...last,
          thinking: state.thinkingContent,
          thinkingDuration: duration,
        };
      }
      return {
        ...state,
        messages,
        isThinking: false,
        thinkingStartTime: null,
      };
    }

    default:
      return state;
  }
}

// ── Hook ───────────────────────────────────────────

interface UseChatOptions {
  token: string | null;
  baseUrl: string;
}

export function useChat({ token, baseUrl }: UseChatOptions) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const conversationIdRef = useRef<string | null>(null);
  const [isServiceReachable, setIsServiceReachable] = useState(false);
  const healthAbortRef = useRef<AbortController | null>(null);

  /* ── Health check: verify agent service is reachable ── */
  useEffect(() => {
    if (!token || !baseUrl) {
      setIsServiceReachable(false);
      return;
    }

    // Cancel previous health check
    if (healthAbortRef.current) {
      healthAbortRef.current.abort();
    }

    const controller = new AbortController();
    healthAbortRef.current = controller;

    checkAgentHealth(baseUrl, controller.signal).then((reachable) => {
      if (!controller.signal.aborted) {
        setIsServiceReachable(reachable);
      }
    });

    return () => {
      controller.abort();
    };
  }, [token, baseUrl]);

  const handleEvent = useCallback((event: AgentSSEEvent) => {
    switch (event.event) {
      case 'token':
        dispatch({ type: 'APPEND_TOKEN', content: event.data.content });
        break;

      case 'thinking':
        console.log('[useChat] thinking event:', event.data.done ? 'DONE' : `delta(${event.data.content?.length ?? 0} chars)`);
        if (!event.data.done) {
          // Thinking delta — APPEND_THINKING auto-starts if needed
          if (event.data.content) {
            dispatch({ type: 'APPEND_THINKING', content: event.data.content });
          }
        } else {
          // Thinking done
          dispatch({ type: 'STOP_THINKING' });
        }
        break;

      case 'tool_start':
        dispatch({
          type: 'ADD_TOOL_CALL',
          id: event.data.id,
          name: event.data.name,
          arguments: event.data.arguments,
        });
        break;

      case 'tool_result':
        dispatch({
          type: 'UPDATE_TOOL_CALL',
          id: event.data.id,
          status: event.data.success ? 'success' : 'error',
          duration: event.data.duration,
          result: event.data.success ? event.data.summary : undefined,
          error: event.data.success ? undefined : event.data.summary,
          screenshotBase64: event.data.screenshotBase64,
        });
        break;

      case 'turn_count':
        dispatch({ type: 'SET_TURN_INFO', current: event.data.current, max: event.data.max });
        break;

      case 'done':
        conversationIdRef.current = event.data.conversationId;
        dispatch({ type: 'SET_CONVERSATION_ID', id: event.data.conversationId });
        dispatch({ type: 'STOP_STREAMING' });
        break;

      case 'error':
        dispatch({ type: 'SET_ERROR', message: event.data.message });
        break;

      case 'context_loading':
        dispatch({ type: 'SET_CONTEXT_LOADING', isLoading: true });
        break;

      case 'context_update':
        dispatch({ type: 'SET_CONTEXT_LOADING', isLoading: false });
        break;

      case 'verify_screenshot':
        dispatch({
          type: 'ADD_SCREENSHOT',
          base64: event.data.base64,
          nodeId: event.data.nodeId,
          analysis: event.data.analysis,
        });
        break;

      case 'verify_layout':
        dispatch({
          type: 'ADD_LAYOUT_VERIFY',
          problems: event.data.problems,
          analysis: event.data.analysis,
        });
        break;

      default:
        break;
    }
  }, []);

  const sendMessage = useCallback(
    async (message: string) => {
      if (!token) return;

      dispatch({ type: 'ADD_USER_MESSAGE', content: message });
      dispatch({ type: 'START_STREAMING' });

      try {
        // Read model and provider from localStorage
        // Defaults must match ChatPanel's DEFAULT_MODEL to avoid UI/request mismatch
        const model = (() => {
          try { return localStorage.getItem('vibe-design-agent-model') ?? 'claude-sonnet-4-6'; } catch { return 'claude-sonnet-4-6'; }
        })();
        const provider = (() => {
          try { return localStorage.getItem('vibe-design-agent-provider') ?? 'anthropic'; } catch { return 'anthropic'; }
        })() as 'anthropic' | 'deepseek';

        await sendChatMessage({
          baseUrl,
          token,
          message,
          conversationId: conversationIdRef.current ?? undefined,
          config: { model, provider },
          onEvent: handleEvent,
        });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        if (errMsg !== 'AbortError' && errMsg !== 'The user aborted a request.') {
          dispatch({ type: 'SET_ERROR', message: errMsg });
        }
      }
    },
    [token, baseUrl, handleEvent],
  );

  const stopGeneration = useCallback(() => {
    cancelChatRequest();
    dispatch({ type: 'STOP_STREAMING' });
  }, []);

  return {
    messages: state.messages,
    toolCalls: state.toolCalls,
    screenshots: state.screenshots,
    layoutVerifications: state.layoutVerifications,
    isStreaming: state.isStreaming,
    isGatheringContext: state.isGatheringContext,
    thinkingContent: state.thinkingContent,
    isThinking: state.isThinking,
    conversationId: state.conversationId,
    turnInfo: state.turnInfo,
    isServiceReachable,
    sendMessage,
    stopGeneration,
  };
}
