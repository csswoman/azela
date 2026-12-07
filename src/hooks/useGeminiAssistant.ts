import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { AI_CONSENT_REVOKED_EVENT } from '@/lib/ai/consent';
import type { ContextCategory } from '@/lib/ai/contextSelection';
import { ChatMessage } from '@/types';
import { sendChatMessage, analyzeImage, analyzeVideo } from '@/services/geminiService';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { toISODate } from '@/lib/planner/week';
import {
  exportFilename,
  formatConversationMarkdown,
  loadConversations,
  makeConversationTitle,
  removeConversation,
  saveConversations,
  upsertConversation,
  type ConversationKind,
  type SavedConversation,
} from '@/lib/ai/chatHistory';

export const useGeminiAssistant = (initialMessages: ChatMessage[], language: 'en' | 'es' = 'en') => {
  const { cycleInfo } = useCycleInfo();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [conversations, setConversations] = useState<SavedConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isImageLoading, setIsImageLoading] = useState(false);
  const [isVideoLoading, setIsVideoLoading] = useState(false);
  // Health categories attached to this conversation. Never persisted: default is none.
  const [contextCategories, setContextCategories] = useState<ContextCategory[]>([]);
  // Bumped on every reset so an answer to an older conversation or account is dropped.
  const epoch = useRef(0);
  const initialRef = useRef(initialMessages);
  initialRef.current = initialMessages;
  const userIdRef = useRef<string | null>(null);
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeConversationId;
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const conversationsRef = useRef<SavedConversation[]>(conversations);
  conversationsRef.current = conversations;

  const resetConversation = (categories: ContextCategory[]) => {
    epoch.current += 1;
    setIsChatLoading(false);
    setActiveConversationId(null);
    setMessages(initialRef.current);
    setContextCategories(categories);
  };

  const persistConversation = (
    convId: string,
    kind: ConversationKind,
    title: string,
    nextMessages: ChatMessage[],
  ) => {
    const now = new Date().toISOString();
    const existing = conversationsRef.current.find((c) => c.id === convId);
    const conv: SavedConversation = {
      id: convId,
      kind,
      title: existing?.title || title,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      messages: nextMessages,
    };
    const updated = upsertConversation(conversationsRef.current, conv);
    conversationsRef.current = updated;
    setConversations(updated);
    saveConversations(userIdRef.current, updated);
  };

  /** Reducing categories restarts the conversation (previous replies may contain the removed data). Returns false if she cancels. */
  const changeContextCategories = (next: ContextCategory[]) => {
    if (isChatLoading) return false;
    const reduced = contextCategories.some((c) => !next.includes(c));
    if (!reduced) {
      setContextCategories(next);
      return true;
    }
    if (
      messages.length > 1 &&
      !window.confirm(
        language === 'es'
          ? 'Al quitar datos se reiniciará esta conversación para no reenviar lo anterior. Lo ya enviado a Google no se puede retirar desde aquí. ¿Continuar?'
          : 'Removing data restarts this conversation so earlier messages are not sent again. What was already sent to Google cannot be withdrawn from here. Continue?',
      )
    ) {
      return false;
    }
    resetConversation(next);
    return true;
  };

  useEffect(() => {
    let mounted = true;
    const syncAccountHistory = (uid: string | null) => {
      userIdRef.current = uid;
      const list = loadConversations(uid);
      conversationsRef.current = list;
      setConversations(list);
      const latestChat = list.find((c) => c.kind === 'chat');
      if (latestChat) {
        setActiveConversationId(latestChat.id);
        setMessages(latestChat.messages.length ? latestChat.messages : initialRef.current);
      } else {
        setActiveConversationId(null);
        setMessages(initialRef.current);
      }
      setContextCategories([]);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      syncAccountHistory(session?.user?.id ?? null);
    });

    const reset = () => resetConversation([]);
    window.addEventListener(AI_CONSENT_REVOKED_EVENT, reset);
    let prevUserId: string | undefined;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, session) => {
      const id = session?.user?.id ?? null;
      if (prevUserId !== undefined && id !== prevUserId) {
        epoch.current += 1;
        setIsChatLoading(false);
        syncAccountHistory(id);
      }
      prevUserId = id ?? undefined;
    });
    return () => {
      mounted = false;
      window.removeEventListener(AI_CONSENT_REVOKED_EVENT, reset);
      subscription.unsubscribe();
    };
  }, []);

  const startNewConversation = () => {
    if (isChatLoading) return;
    resetConversation([]);
  };

  const selectConversation = (id: string): SavedConversation | null => {
    if (isChatLoading) return null;
    const target = conversationsRef.current.find((c) => c.id === id) ?? null;
    if (!target) return null;
    if (target.kind === 'chat') {
      epoch.current += 1;
      setActiveConversationId(target.id);
      setMessages(target.messages);
      setContextCategories([]);
    }
    return target;
  };

  const deleteConversation = (id: string) => {
    const next = removeConversation(conversationsRef.current, id);
    conversationsRef.current = next;
    setConversations(next);
    saveConversations(userIdRef.current, next);
    if (activeIdRef.current === id) {
      resetConversation([]);
    }
  };

  const exportConversation = (id?: string) => {
    const target = id
      ? conversationsRef.current.find((c) => c.id === id)
      : conversationsRef.current.find((c) => c.id === activeIdRef.current) ??
        (messagesRef.current.length > 1
          ? {
              id: activeIdRef.current ?? 'current',
              kind: 'chat' as const,
              title: makeConversationTitle(
                messagesRef.current.find((m) => m.role === 'user')?.text ?? '',
                'chat',
                language,
              ),
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              messages: messagesRef.current,
            }
          : null);
    if (!target) return;
    const md = formatConversationMarkdown(target, language);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFilename(target);
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;

    const nowIso = new Date().toISOString();
    const newMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text,
      createdAt: nowIso,
    };

    const myEpoch = epoch.current;
    const convId = activeIdRef.current ?? `chat-${Date.now()}`;
    if (!activeIdRef.current) setActiveConversationId(convId);
    const title = makeConversationTitle(text, 'chat', language);
    const prevMessages = messagesRef.current;
    const withUser = [...prevMessages, newMessage];
    messagesRef.current = withUser;
    setMessages(withUser);
    persistConversation(convId, 'chat', title, withUser);
    setIsChatLoading(true);

    try {
      const validHistoryMessages = prevMessages.at(0)?.role === 'model' ? prevMessages.slice(1) : prevMessages;
      const history = validHistoryMessages.map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const responseText = await sendChatMessage(
        text,
        history,
        language,
        cycleInfo ? { phase: cycleInfo.phase, cycleDay: cycleInfo.cycleDay } : undefined,
        toISODate(new Date()),
        contextCategories,
      );
      if (myEpoch !== epoch.current) return;

      const botMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: responseText,
        createdAt: new Date().toISOString(),
      };
      const withReply = [...messagesRef.current, botMessage];
      messagesRef.current = withReply;
      setMessages(withReply);
      persistConversation(convId, 'chat', title, withReply);
    } catch (error) {
      if (myEpoch !== epoch.current) return;
      console.error('Assistant Error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      const errorText =
        language === 'es'
          ? `Error: ${errorMessage}. Por favor verifica tu clave API y conexión.`
          : `Error: ${errorMessage}. Please check your API key and connection.`;
      const withErr = [
        ...messagesRef.current,
        {
          id: Date.now().toString(),
          role: 'model' as const,
          text: errorText,
          createdAt: new Date().toISOString(),
        },
      ];
      messagesRef.current = withErr;
      setMessages(withErr);
    } finally {
      if (myEpoch === epoch.current) setIsChatLoading(false);
    }
  };

  const handleImageAnalysis = async (image: string, prompt: string) => {
    setIsImageLoading(true);
    try {
      const result = await analyzeImage(image, prompt);
      const nowIso = new Date().toISOString();
      const userPrompt = prompt.trim() || (language === 'es' ? 'Análisis de imagen' : 'Image analysis');
      persistConversation(`image-${Date.now()}`, 'image', makeConversationTitle(userPrompt, 'image', language), [
        { id: `${Date.now()}-u`, role: 'user', text: userPrompt, createdAt: nowIso },
        { id: `${Date.now()}-m`, role: 'model', text: result, createdAt: nowIso },
      ]);
      return result;
    } catch (error) {
      throw error;
    } finally {
      setIsImageLoading(false);
    }
  };

  const handleVideoAnalysis = async (video: string, prompt: string) => {
    setIsVideoLoading(true);
    try {
      const result = await analyzeVideo(video, prompt);
      const nowIso = new Date().toISOString();
      const userPrompt = prompt.trim() || (language === 'es' ? 'Análisis de video' : 'Video analysis');
      persistConversation(`video-${Date.now()}`, 'video', makeConversationTitle(userPrompt, 'video', language), [
        { id: `${Date.now()}-u`, role: 'user', text: userPrompt, createdAt: nowIso },
        { id: `${Date.now()}-m`, role: 'model', text: result, createdAt: nowIso },
      ]);
      return result;
    } catch (error) {
      throw error;
    } finally {
      setIsVideoLoading(false);
    }
  };

  return {
    messages,
    conversations,
    activeConversationId,
    isChatLoading,
    isImageLoading,
    isVideoLoading,
    contextCategories,
    changeContextCategories,
    handleSendMessage,
    handleImageAnalysis,
    handleVideoAnalysis,
    startNewConversation,
    selectConversation,
    deleteConversation,
    exportConversation,
  };
};
