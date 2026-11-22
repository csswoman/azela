import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { AI_CONSENT_REVOKED_EVENT } from '@/lib/ai/consent';
import type { ContextCategory } from '@/lib/ai/contextSelection';
import { ChatMessage } from '@/types';
import { sendChatMessage, analyzeImage, analyzeVideo } from '@/services/geminiService';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { toISODate } from '@/lib/planner/week';

export const useGeminiAssistant = (initialMessages: ChatMessage[], language: 'en' | 'es' = 'en') => {
    const { cycleInfo } = useCycleInfo();
    const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
    const [isChatLoading, setIsChatLoading] = useState(false);
    const [isImageLoading, setIsImageLoading] = useState(false);
    const [isVideoLoading, setIsVideoLoading] = useState(false);
    // Health categories attached to this conversation. Never persisted: default is none.
    const [contextCategories, setContextCategories] = useState<ContextCategory[]>([]);
    // Bumped on every reset so an answer to an older conversation or account is dropped.
    const epoch = useRef(0);
    const initialRef = useRef(initialMessages);
    initialRef.current = initialMessages;

    const resetConversation = (categories: ContextCategory[]) => {
        epoch.current += 1;
        setIsChatLoading(false);
        setMessages(initialRef.current);
        setContextCategories(categories);
    };

    /** Reducing categories restarts the conversation (previous replies may contain the removed data). Returns false if she cancels. */
    const changeContextCategories = (next: ContextCategory[]) => {
        if (isChatLoading) return false;
        const reduced = contextCategories.some(c => !next.includes(c));
        if (!reduced) { setContextCategories(next); return true; }
        if (messages.length > 1 && !window.confirm(language === 'es'
            ? 'Al quitar datos se reiniciará esta conversación para no reenviar lo anterior. Lo ya enviado a Google no se puede retirar desde aquí. ¿Continuar?'
            : 'Removing data restarts this conversation so earlier messages are not sent again. What was already sent to Google cannot be withdrawn from here. Continue?')) return false;
        resetConversation(next);
        return true;
    };

    // Withdrawn consent or a different account: clear selection and history.
    useEffect(() => {
        const reset = () => resetConversation([]);
        window.addEventListener(AI_CONSENT_REVOKED_EVENT, reset);
        let userId: string | undefined;
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
            const id = session?.user?.id;
            if (userId !== undefined && id !== userId) reset();
            userId = id;
        });
        return () => { window.removeEventListener(AI_CONSENT_REVOKED_EVENT, reset); subscription.unsubscribe(); };
    }, []);

    const handleSendMessage = async (text: string) => {
        if (!text.trim()) return;

        const newMessage: ChatMessage = {
            id: Date.now().toString(),
            role: 'user',
            text
        };

        const myEpoch = epoch.current;
        setMessages(prev => [...prev, newMessage]);
        setIsChatLoading(true);

        try {
            const validHistoryMessages = messages.at(0)?.role === 'model' ? messages.slice(1) : messages;
            const history = validHistoryMessages.map(m => ({
                role: m.role,
                parts: [{ text: m.text }]
            }));

            const responseText = await sendChatMessage(
                text,
                history,
                language,
                cycleInfo ? { phase: cycleInfo.phase, cycleDay: cycleInfo.cycleDay } : undefined,
                toISODate(new Date()),
                contextCategories
            );
            if (myEpoch !== epoch.current) return;

            const botMessage: ChatMessage = {
                id: (Date.now() + 1).toString(),
                role: 'model',
                text: responseText
            };
            setMessages(prev => [...prev, botMessage]);
        } catch (error) {
            if (myEpoch !== epoch.current) return;
            console.error("Assistant Error:", error);
            const errorMessage = error instanceof Error ? error.message : "Unknown error";
            const errorText = language === 'es'
                ? `Error: ${errorMessage}. Por favor verifica tu clave API y conexión.`
                : `Error: ${errorMessage}. Please check your API key and connection.`;
            setMessages(prev => [...prev, {
                id: Date.now().toString(),
                role: 'model',
                text: errorText
            }]);
        } finally {
            if (myEpoch === epoch.current) setIsChatLoading(false);
        }
    };

    const handleImageAnalysis = async (image: string, prompt: string) => {
        setIsImageLoading(true);
        try {
            const result = await analyzeImage(image, prompt);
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
            return result;
        } catch (error) {
            throw error;
        } finally {
            setIsVideoLoading(false);
        }
    };

    return {
        messages,
        isChatLoading,
        isImageLoading,
        isVideoLoading,
        contextCategories,
        changeContextCategories,
        handleSendMessage,
        handleImageAnalysis,
        handleVideoAnalysis
    };
};
