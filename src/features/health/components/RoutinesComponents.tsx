import React from 'react';
import { WorkoutVideo } from '@/types/exercises';
import { youtubeEmbedUrl } from '@/lib/youtube';
import { Dialog } from '@/components/ui/Dialog';
import { useLanguage } from '@/i18n/LanguageContext';

export const TARGET_LABELS_ES: Record<string, string> = {
    abs: 'Abdominales',
    abductors: 'Abductores',
    adductors: 'Aductores',
    biceps: 'Bíceps',
    calves: 'Pantorrillas',
    cardiovascular: 'Cardiovascular',
    'cardiovascular system': 'Cardiovascular',
    delts: 'Deltoides',
    forearms: 'Antebrazos',
    glutes: 'Glúteos',
    hamstrings: 'Isquiotibiales',
    lats: 'Dorsales',
    'levator scapulae': 'Elevador de la escápula',
    pectorals: 'Pectorales',
    quads: 'Cuádriceps',
    'serratus anterior': 'Serrato anterior',
    spine: 'Columna',
    traps: 'Trapecios',
    triceps: 'Tríceps',
    'upper back': 'Espalda alta',
};

export const TARGET_LABELS_EN: Record<string, string> = {
    abs: 'Abs',
    abductors: 'Abductors',
    adductors: 'Adductors',
    biceps: 'Biceps',
    calves: 'Calves',
    cardiovascular: 'Cardio',
    'cardiovascular system': 'Cardio System',
    delts: 'Deltoids',
    forearms: 'Forearms',
    glutes: 'Glutes',
    hamstrings: 'Hamstrings',
    lats: 'Lats',
    'levator scapulae': 'Levator Scapulae',
    pectorals: 'Pectorals',
    quads: 'Quads',
    'serratus anterior': 'Serratus Anterior',
    spine: 'Spine',
    traps: 'Traps',
    triceps: 'Triceps',
    'upper back': 'Upper Back',
};

export const formatTargetLocalized = (t: string, lang: 'es' | 'en' = 'es'): string => {
    const key = t.toLowerCase();
    if (lang === 'en') return TARGET_LABELS_EN[key] || t;
    return TARGET_LABELS_ES[key] || t;
};

const PHASE_DISPLAY_EN: Record<string, string> = {
    menstrual: 'Menstrual Phase',
    follicular: 'Follicular Phase',
    ovulation: 'Ovulatory Phase',
    luteal: 'Luteal Phase',
    'Fase Menstrual': 'Menstrual Phase',
    'Fase Folicular': 'Follicular Phase',
    'Fase Ovulatoria': 'Ovulatory Phase',
    'Fase Lútea': 'Luteal Phase',
};

const PHASE_DISPLAY_ES: Record<string, string> = {
    menstrual: 'Fase Menstrual',
    follicular: 'Fase Folicular',
    ovulation: 'Fase Ovulatoria',
    luteal: 'Fase Lútea',
    'Menstrual Phase': 'Fase Menstrual',
    'Follicular Phase': 'Fase Folicular',
    'Ovulatory Phase': 'Fase Ovulatoria',
    'Luteal Phase': 'Fase Lútea',
};

export const formatPhaseLocalized = (phase: string, lang: 'es' | 'en' = 'es'): string => {
    if (lang === 'en') return PHASE_DISPLAY_EN[phase] || phase;
    return PHASE_DISPLAY_ES[phase] || phase;
};

export const CATEGORY_LABEL_ES: Record<string, string> = {
    gym: 'Fuerza / Gym',
    dance: 'Danza',
    yoga: 'Yoga',
    pilates: 'Pilates'
};

export const CATEGORY_LABEL_EN: Record<string, string> = {
    gym: 'Strength / Gym',
    dance: 'Dance',
    yoga: 'Yoga',
    pilates: 'Pilates'
};

export const INTENSITY_LABEL_ES: Record<string, string> = {
    low: 'Baja',
    medium: 'Media',
    high: 'Alta'
};

export const INTENSITY_LABEL_EN: Record<string, string> = {
    low: 'Low',
    medium: 'Medium',
    high: 'High'
};

export const VideoModal: React.FC<{
    video: WorkoutVideo | null;
    onClose: () => void;
    onCompleteWorkout?: () => void;
    /** This video is already in today's history. */
    isLogged?: boolean;
    /** Shown above the footer when the video could not be saved. */
    error?: string;
}> = ({ video, onClose, onCompleteWorkout, isLogged, error }) => {
    const { language } = useLanguage();
    const isEn = language === 'en';
    const intensityMap = isEn ? INTENSITY_LABEL_EN : INTENSITY_LABEL_ES;
    const categoryMap = isEn ? CATEGORY_LABEL_EN : CATEGORY_LABEL_ES;

    if (!video) return null;

    return (
        <Dialog
            title={video.title}
            description={`${video.channelName} · ${categoryMap[video.category] || video.category}`}
            onClose={onClose}
            size="xl"
            bodyClassName="!p-0"
            footer={
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {error && <p role="alert" className="w-full text-sm font-medium text-destructive">{error}</p>}
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-secondary text-xs font-semibold text-muted-foreground">
                            <span className="material-symbols-outlined !text-sm">schedule</span>
                            {video.durationMinutes} {isEn ? 'minutes' : 'minutos'}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-secondary text-xs font-semibold text-muted-foreground">
                            {isEn ? `Intensity: ${intensityMap[video.intensity]}` : `Intensidad ${intensityMap[video.intensity]}`}
                        </span>
                    </div>

                    {onCompleteWorkout && (
                        <button
                            onClick={() => {
                                onCompleteWorkout();
                            }}
                            disabled={isLogged}
                            className={`flex items-center gap-2 px-5 min-h-11 rounded-full text-sm font-bold transition-colors ${
                                isLogged
                                    ? 'bg-leaf/10 text-leaf border border-leaf/20 cursor-default'
                                    : 'bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer'
                            }`}
                        >
                            <span className="material-symbols-outlined !text-base">
                                {isLogged ? 'check_circle' : 'task_alt'}
                            </span>
                            {isLogged ? (isEn ? 'Saved in today’s history' : 'Guardado en tu historial de hoy') : (isEn ? 'Mark as completed' : 'Marcar como completado')}
                        </button>
                    )}
                </div>
            }
        >
            <div className="relative aspect-video w-full bg-black">
                <iframe
                    src={youtubeEmbedUrl(video.videoId, true)}
                    title={video.title}
                    className="absolute inset-0 w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                />
            </div>
        </Dialog>
    );
};
