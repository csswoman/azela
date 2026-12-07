import React, { useState } from 'react';
import { AssistantTab } from '@/types';
import { useGeminiAssistant } from '@/hooks/useGeminiAssistant';
import { Icon } from '@/components/ui/Icon';
import { CompanionAvatar } from '@/components/ui/CompanionAvatar';
import { ChatTab } from './components/ChatTab';
import { ImageTab } from './components/ImageTab';
import { VideoTab } from './components/VideoTab';
import { useLanguage } from '@/i18n/LanguageContext';
import type { SavedConversation } from '@/lib/ai/chatHistory';

interface SmartAssistantProps {
  onClose: () => void;
}

function formatHistoryDate(iso: string, es: boolean): string {
  const day = iso.slice(0, 10);
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (day === todayIso) return es ? 'Hoy' : 'Today';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return day;
  return parsed.toLocaleDateString(es ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' });
}

const SmartAssistant: React.FC<SmartAssistantProps> = ({ onClose }) => {
  const { language, t } = useLanguage();
  const es = language === 'es';
  const [activeTab, setActiveTab] = useState<AssistantTab>(AssistantTab.CHAT);
  const [historyOpen, setHistoryOpen] = useState(false);

  const initialGreeting = es
    ? '¡Hola! Soy Luna, tu compañera en Azela. ¿Cómo te sientes hoy o con qué comida o rutina te ayudo?'
    : 'Hi! I am Luna, your Azela companion. How are you feeling today, or what meal or routine can I help with?';

  const {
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
  } = useGeminiAssistant([{ id: '1', role: 'model', text: initialGreeting }], language);

  const [inputText, setInputText] = useState('');

  // Image State
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageResult, setImageResult] = useState('');

  // Video State
  const [selectedVideo, setSelectedVideo] = useState<string | null>(null);
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoResult, setVideoResult] = useState('');

  const canExport =
    activeTab === AssistantTab.CHAT
      ? messages.some((m) => m.role === 'user')
      : activeTab === AssistantTab.IMAGE
        ? Boolean(imageResult)
        : Boolean(videoResult);

  const onSend = async () => {
    if (!inputText.trim()) return;
    const text = inputText;
    setInputText('');
    await handleSendMessage(text);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
        setImageResult('');
      };
      reader.readAsDataURL(file);
    } else {
      setSelectedImage(null);
      setImageResult('');
    }
  };

  const onAnalyzeImage = async () => {
    if (!selectedImage) return;
    try {
      const result = await handleImageAnalysis(selectedImage, imagePrompt);
      setImageResult(result);
    } catch {
      setImageResult(es ? 'No se pudo analizar la imagen.' : 'Failed to analyze image.');
    }
  };

  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        alert(
          es
            ? 'El video es demasiado grande para la demo. Por favor usa un clip de menos de 10 MB.'
            : 'Video file too large for this demo. Please use a clip under 10MB.',
        );
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedVideo(reader.result as string);
        setVideoResult('');
      };
      reader.readAsDataURL(file);
    } else {
      setSelectedVideo(null);
      setVideoResult('');
    }
  };

  const onAnalyzeVideo = async () => {
    if (!selectedVideo) return;
    try {
      const result = await handleVideoAnalysis(selectedVideo, videoPrompt);
      setVideoResult(result);
    } catch {
      setVideoResult(es ? 'No se pudo analizar el video.' : 'Failed to analyze video.');
    }
  };

  const handleUnifiedFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('image/')) {
      handleImageSelect(e);
      setActiveTab(AssistantTab.IMAGE);
    } else if (file.type.startsWith('video/')) {
      handleVideoSelect(e);
      setActiveTab(AssistantTab.VIDEO);
    }
  };

  const handleOpenSaved = (conv: SavedConversation) => {
    const loaded = selectConversation(conv.id);
    if (!loaded) return;
    if (loaded.kind === 'chat') {
      setActiveTab(AssistantTab.CHAT);
    } else if (loaded.kind === 'image') {
      setImagePrompt(loaded.messages.find((m) => m.role === 'user')?.text ?? '');
      setImageResult(loaded.messages.find((m) => m.role === 'model')?.text ?? '');
      setActiveTab(AssistantTab.IMAGE);
    } else {
      setVideoPrompt(loaded.messages.find((m) => m.role === 'user')?.text ?? '');
      setVideoResult(loaded.messages.find((m) => m.role === 'model')?.text ?? '');
      setActiveTab(AssistantTab.VIDEO);
    }
    setHistoryOpen(false);
  };

  const handleExportCurrent = () => {
    if (activeTab === AssistantTab.CHAT) {
      exportConversation();
      return;
    }
    const targetKind = activeTab === AssistantTab.IMAGE ? 'image' : 'video';
    const latestMedia = conversations.find((c) => c.kind === targetKind);
    if (latestMedia) exportConversation(latestMedia.id);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-card/95 backdrop-blur-2xl border border-border/80 shadow-2xl rounded-3xl">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border/70 flex items-center justify-between gap-2 bg-card/70 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <CompanionAvatar size={40} mood="happy" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-foreground tracking-tight leading-tight truncate">
              {es ? 'Luna • Tu compañera' : 'Luna • Your companion'}
            </h2>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-leaf opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-leaf"></span>
              </span>
              <span className="text-xs font-medium text-muted-foreground truncate">
                {t.assistantOnline} • {es ? 'Bienestar y escucha' : 'Wellness & listening'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            aria-expanded={historyOpen}
            aria-label={es ? 'Historial de conversaciones' : 'Conversation history'}
            title={es ? 'Historial' : 'History'}
            className={`size-9 rounded-full flex items-center justify-center transition-colors relative ${
              historyOpen
                ? 'bg-rosa-soft text-vino'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
            }`}
          >
            <Icon name="history" size={19} />
            {conversations.length > 0 && (
              <span className="sr-only">({conversations.length})</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              startNewConversation();
              setHistoryOpen(false);
              setActiveTab(AssistantTab.CHAT);
            }}
            disabled={isChatLoading}
            aria-label={es ? 'Nueva conversación' : 'New conversation'}
            title={es ? 'Nueva conversación' : 'New conversation'}
            className="size-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors disabled:opacity-40"
          >
            <Icon name="add_comment" size={18} />
          </button>
          <button
            type="button"
            onClick={handleExportCurrent}
            disabled={!canExport}
            aria-label={es ? 'Exportar conversación' : 'Export conversation'}
            title={es ? 'Exportar en Markdown' : 'Export as Markdown'}
            className="size-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Icon name="download" size={18} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
            aria-label={es ? 'Cerrar asistente' : 'Close assistant'}
          >
            <Icon name="close" size={18} weight="bold" />
          </button>
        </div>
      </div>

      {/* Segmented Tabs */}
      {!historyOpen && (
        <div className="px-3.5 pt-2.5 pb-2 bg-background/30 border-b border-border/50">
          <div role="tablist" className="grid grid-cols-3 p-1 rounded-xl bg-secondary/60 border border-border/40 gap-1 text-xs">
            {[
              { id: AssistantTab.CHAT, label: t.chat, icon: 'chat_circle_dots' },
              { id: AssistantTab.IMAGE, label: t.image, icon: 'photo_camera' },
              { id: AssistantTab.VIDEO, label: t.video, icon: 'videocam' },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-card text-foreground shadow-sm border border-border/50'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/80'
                }`}
              >
                <Icon name={tab.icon} size={15} weight={activeTab === tab.id ? 'bold' : 'regular'} />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-hidden p-3 sm:p-4 relative flex flex-col">
        {historyOpen ? (
          <div className="flex flex-col h-full overflow-hidden">
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-border/50">
              <h3 className="text-sm font-bold text-foreground">
                {es ? 'Conversaciones guardadas' : 'Saved conversations'}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-xs font-semibold text-primary hover:underline min-h-8 px-2"
              >
                {es ? 'Volver' : 'Back'}
              </button>
            </div>
            {conversations.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-4 text-muted-foreground">
                <Icon name="forum" size={32} className="mb-2 opacity-60" />
                <p className="text-sm font-medium text-foreground">
                  {es ? 'Todavía no hay conversaciones guardadas' : 'No saved conversations yet'}
                </p>
                <p className="mt-1 text-xs">
                  {es
                    ? 'Tus chats y análisis de imagen o video aparecerán aquí para que puedas volver a consultarlos o exportarlos.'
                    : 'Your chats and image or video analyses will appear here so you can revisit or export them.'}
                </p>
              </div>
            ) : (
              <ul className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 scrollbar-hide">
                {conversations.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  const kindIcon =
                    conv.kind === 'image'
                      ? 'photo_camera'
                      : conv.kind === 'video'
                        ? 'videocam'
                        : 'chat_circle_dots';
                  const lastReply = [...conv.messages]
                    .reverse()
                    .find((m) => m.role === 'model' && m.id !== '1')?.text;
                  return (
                    <li
                      key={conv.id}
                      className={`rounded-2xl border p-3 transition-colors ${
                        isActive ? 'border-rosa bg-rosa-soft/30' : 'border-border/70 bg-secondary/40 hover:bg-secondary/70'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <Icon name={kindIcon} size={18} className="text-primary mt-0.5 shrink-0" />
                        <button
                          type="button"
                          onClick={() => handleOpenSaved(conv)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                              {conv.title}
                            </span>
                            <span className="text-xs text-muted-foreground shrink-0">
                              {formatHistoryDate(conv.updatedAt, es)}
                            </span>
                          </div>
                          {lastReply && (
                            <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                              {lastReply}
                            </p>
                          )}
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => exportConversation(conv.id)}
                            aria-label={es ? 'Exportar conversación' : 'Export conversation'}
                            title={es ? 'Exportar' : 'Export'}
                            className="size-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-background/60"
                          >
                            <Icon name="download" size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteConversation(conv.id)}
                            aria-label={es ? 'Eliminar conversación' : 'Delete conversation'}
                            title={es ? 'Eliminar' : 'Delete'}
                            className="size-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-background/60"
                          >
                            <Icon name="delete" size={16} />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <>
            {activeTab === AssistantTab.CHAT && (
              <ChatTab
                messages={messages.map((m) => (m.id === '1' ? { ...m, text: initialGreeting } : m))}
                inputText={inputText}
                setInputText={setInputText}
                isChatLoading={isChatLoading}
                onSend={onSend}
                onFileSelect={handleUnifiedFileSelect}
                contextCategories={contextCategories}
                onChangeContextCategories={changeContextCategories}
              />
            )}

            {activeTab === AssistantTab.IMAGE && (
              <ImageTab
                selectedImage={selectedImage}
                imagePrompt={imagePrompt}
                setImagePrompt={setImagePrompt}
                imageResult={imageResult}
                isImageLoading={isImageLoading}
                onImageSelect={handleImageSelect}
                onAnalyzeImage={onAnalyzeImage}
              />
            )}

            {activeTab === AssistantTab.VIDEO && (
              <VideoTab
                selectedVideo={selectedVideo}
                videoPrompt={videoPrompt}
                setVideoPrompt={setVideoPrompt}
                videoResult={videoResult}
                isVideoLoading={isVideoLoading}
                onVideoSelect={handleVideoSelect}
                onAnalyzeVideo={onAnalyzeVideo}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default SmartAssistant;
