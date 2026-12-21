import React, { useState } from 'react';
import { AssistantTab } from '@/types';
import { useGeminiAssistant } from '@/hooks/useGeminiAssistant';
import { Icon } from '@/components/ui/Icon';
import { CompanionAvatar } from '@/components/ui/CompanionAvatar';
import { ChatTab } from './components/ChatTab';
import { ImageTab } from './components/ImageTab';
import { VideoTab } from './components/VideoTab';
import { VerifiedModePanel } from './components/VerifiedModePanel';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { CONVERSATION_RETENTION_DAYS, MAX_CONVERSATIONS, type SavedConversation } from '@/lib/ai/chatHistory';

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
  const { hideNumbers } = useDisplayPrefs();
  const es = language === 'es';
  const [activeTab, setActiveTab] = useState<AssistantTab>(AssistantTab.CHAT);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySection, setHistorySection] = useState<'conversations' | 'favorites'>('conversations');

  const initialGreeting = es
    ? '¡Hola! Soy Luna, tu compañera en Azela. ¿Cómo te sientes hoy o con qué comida o rutina te ayudo?'
    : 'Hi! I am Luna, your Azela companion. How are you feeling today, or what meal or routine can I help with?';

  const {
    currentUserId,
    messages,
    conversations,
    favorites,
    verifiedHistoryEnabled,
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
    clearHistory,
    toggleVerifiedHistory,
    saveVerifiedToHistory,
    addFavorite,
    deleteFavorite,
    clearFavorites,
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

  const MAX_MEDIA_BYTES = 3 * 1024 * 1024;

  const compressImageToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onloadend = () => {
        const original = String(reader.result ?? '');
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(original);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => resolve(original);
        img.src = original;
      };
      reader.readAsDataURL(file);
    });

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void compressImageToDataUrl(file).then((dataUrl) => {
        if (dataUrl.length > 4_200_000) {
          alert(
            es
              ? 'La imagen es demasiado grande. Usa una imagen más ligera (<3 MB).'
              : 'Image file too large. Please use a smaller image (<3 MB).',
          );
          return;
        }
        setSelectedImage(dataUrl);
        setImageResult('');
      }).catch(() => {
        setSelectedImage(null);
        setImageResult('');
      });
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
      if (file.size > MAX_MEDIA_BYTES) {
        alert(
          es
            ? 'El video es demasiado grande. Por favor usa un clip de menos de 3 MB.'
            : 'Video file too large. Please use a clip under 3 MB.',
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
    if (loaded.kind === 'verified') return;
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
          <div role="tablist" className="grid grid-cols-4 p-1 rounded-xl bg-secondary/60 border border-border/40 gap-1 text-xs">
            {[
              { id: AssistantTab.VERIFIED, label: es ? 'Datos' : 'Data', icon: 'verified' },
              { id: AssistantTab.CHAT, label: t.chat, icon: 'chat_circle_dots' },
              { id: AssistantTab.IMAGE, label: t.image, icon: 'photo_camera' },
              { id: AssistantTab.VIDEO, label: t.video, icon: 'videocam' },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-xs font-semibold transition-all min-h-9 ${
                  activeTab === tab.id
                    ? 'bg-card text-foreground shadow-sm border border-border/50'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/80'
                }`}
              >
                <Icon name={tab.icon} size={15} weight={activeTab === tab.id ? 'bold' : 'regular'} />
                <span className="truncate">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-hidden p-3 sm:p-4 relative flex flex-col">
        {historyOpen ? (
          <div className="flex flex-col h-full overflow-hidden gap-2">
            <div className="flex items-center justify-between pb-2 border-b border-border/50">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={historySection === 'conversations'}
                  onClick={() => setHistorySection('conversations')}
                  className={`min-h-10 rounded-full px-3 text-xs font-semibold ${
                    historySection === 'conversations' ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {es ? 'Historial' : 'History'} ({conversations.length})
                </button>
                <button
                  type="button"
                  aria-pressed={historySection === 'favorites'}
                  onClick={() => setHistorySection('favorites')}
                  className={`min-h-10 rounded-full px-3 text-xs font-semibold ${
                    historySection === 'favorites' ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {es ? 'Favoritas' : 'Favorites'} ({favorites.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-xs font-semibold text-primary hover:underline min-h-10 px-2"
              >
                {es ? 'Volver' : 'Back'}
              </button>
            </div>

            {historySection === 'conversations' ? (
              <>
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-muted/50 px-3 py-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer text-foreground min-h-10">
                    <input
                      type="checkbox"
                      checked={verifiedHistoryEnabled}
                      onChange={(e) => toggleVerifiedHistory(e.target.checked)}
                      className="size-4 accent-primary shrink-0"
                    />
                    <span>
                      {es ? 'Guardar consultas verificables en historial' : 'Save verifiable queries in history'}
                    </span>
                  </label>
                  {conversations.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(es ? '¿Eliminar todo el historial de conversaciones en este dispositivo?' : 'Delete all conversation history on this device?')) {
                          clearHistory();
                        }
                      }}
                      className="min-h-10 rounded-full px-2.5 text-xs font-semibold text-destructive hover:bg-muted shrink-0"
                    >
                      {es ? 'Borrar todo' : 'Clear all'}
                    </button>
                  )}
                </div>
                {conversations.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-4 text-muted-foreground">
                    <Icon name="forum" size={32} className="mb-2 opacity-60" />
                    <p className="text-sm font-medium text-foreground">
                      {es ? 'Todavía no hay conversaciones guardadas' : 'No saved conversations yet'}
                    </p>
                    <p className="mt-1 text-xs">
                      {es
                        ? `Tus chats y análisis de imagen o video aparecerán aquí. Conservación local: hasta ${MAX_CONVERSATIONS} conversaciones o ${CONVERSATION_RETENTION_DAYS} días.`
                        : `Your chats and image or video analyses will appear here. Local retention: up to ${MAX_CONVERSATIONS} conversations or ${CONVERSATION_RETENTION_DAYS} days.`}
                    </p>
                  </div>
                ) : (
                  <ul className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 scrollbar-hide">
                    {conversations.map((conv) => {
                      if (conv.kind === 'verified') {
                        return (
                          <li key={conv.id} className="rounded-2xl border border-border p-3">
                            <div className="flex items-center gap-2">
                              <Icon name="verified" size={18} />
                              <span className="flex-1 text-sm">{es ? 'Resumen de datos' : 'Data summary'} · {formatHistoryDate(conv.updatedAt, es)}</span>
                              {!hideNumbers && <button className="size-10" aria-label={es ? 'Exportar resumen' : 'Export summary'} onClick={() => exportConversation(conv.id)}><Icon name="download" size={16} /></button>}
                              <button className="size-10" aria-label={es ? 'Eliminar resumen' : 'Delete summary'} onClick={() => deleteConversation(conv.id)}><Icon name="delete" size={16} /></button>
                            </div>
                            {hideNumbers ? <p className="text-sm">{es ? 'Oculto en modo sin números' : 'Hidden in number-free mode'}</p> :
                              <details className="text-sm break-words">
                                <summary className="cursor-pointer py-2">{conv.title}</summary>
                                {conv.messages.map(m => <p key={m.id} className="whitespace-pre-wrap py-1">{m.text}</p>)}
                              </details>}
                          </li>
                        );
                      }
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
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground px-1">
                  <span>{es ? 'Independientes del historial. Pueden contener datos sensibles.' : 'Independent from history. May contain sensitive data.'}</span>
                  {favorites.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(es ? '¿Eliminar todas las respuestas favoritas?' : 'Delete all favorite answers?')) {
                          clearFavorites();
                        }
                      }}
                      className="min-h-10 rounded-full px-2.5 text-xs font-semibold text-destructive hover:bg-muted shrink-0"
                    >
                      {es ? 'Borrar todo' : 'Clear all'}
                    </button>
                  )}
                </div>
                {favorites.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-4 text-muted-foreground">
                    <Icon name="star_outline" size={32} className="mb-2 opacity-60" />
                    <p className="text-sm font-medium text-foreground">
                      {es ? 'Sin respuestas favoritas todavía' : 'No favorite answers yet'}
                    </p>
                  </div>
                ) : (
                  <ul className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 scrollbar-hide">
                    {favorites.map((fav) => {
                      const hiddenByNoNumbers = hideNumbers && !fav.hideNumbers;
                      return (
                        <li key={fav.id} className="rounded-2xl border border-border/70 bg-secondary/40 p-3 flex flex-col gap-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-foreground truncate">{fav.question}</p>
                              <p className="text-xs text-muted-foreground">
                                {formatHistoryDate(fav.createdAt, es)}
                                {fav.windowLabel ? ` · ${fav.windowLabel}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteFavorite(fav.id)}
                              aria-label={es ? 'Eliminar favorita' : 'Delete favorite'}
                              className="size-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-background/60 shrink-0"
                            >
                              <Icon name="delete" size={16} />
                            </button>
                          </div>
                          <p className="text-xs text-foreground/90 whitespace-pre-line">
                            {hiddenByNoNumbers
                              ? (es ? 'Oculta porque contiene cifras y tienes activo el modo sin números.' : 'Hidden because it contains numbers while no-numbers mode is on.')
                              : fav.text}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </div>
        ) : (
          <>
            {activeTab === AssistantTab.VERIFIED && (
              <VerifiedModePanel
                key={JSON.stringify([currentUserId, hideNumbers])}
                userId={currentUserId}
                verifiedHistoryEnabled={verifiedHistoryEnabled}
                onSaveToHistory={saveVerifiedToHistory}
                onAddFavorite={addFavorite}
              />
            )}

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
