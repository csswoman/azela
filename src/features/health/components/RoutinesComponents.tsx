import React from 'react';
import { Exercise, Routine, WorkoutVideo } from '@/types/exercises';
import { youtubeEmbedUrl, youtubeThumbnailUrl } from '@/lib/youtube';
import { exerciseDisplayName } from '@/data/exerciseNamesEs';
import {
    BODY_PART_LABELS_ES,
    BODY_PART_LABELS_EN,
    EQUIPMENT_LABELS_ES,
    EQUIPMENT_LABELS_EN,
    formatBodyPartLocalized,
    formatEquipmentLocalized,
} from '@/services/exercisesService';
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

interface ExerciseCardProps {
    exercise: Exercise;
    onSave?: () => void;
    saving?: boolean;
    variant?: 'default' | 'horizontal';
    /** Already part of a saved routine: the + button shows a check. */
    added?: boolean;
    /** Short reason shown under the name. */
    note?: string;
}

export const ExerciseCard: React.FC<ExerciseCardProps> = ({ exercise, onSave, saving, variant = 'default', added, note }) => {
    const { language } = useLanguage();
    const isEn = language === 'en';
    const displayName = exerciseDisplayName(exercise, language);
    const bodyPartLabel = formatBodyPartLocalized(exercise.bodyPart, language);
    const equipmentLabel = formatEquipmentLocalized(exercise.equipment, language);
    const targetLabel = formatTargetLocalized(exercise.target, language);

    if (variant === 'horizontal') {
        return (
            <div className="flex flex-row items-stretch rounded-2xl bg-card overflow-hidden hover:border-primary/40 transition-colors border border-border group h-full">
                <div className="w-28 sm:w-44 min-h-28 sm:min-h-44 self-stretch overflow-hidden bg-white dark:brightness-90 shrink-0">
                    <img
                        src={exercise.gifUrl || '/exercise-fallback.png'}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500"
                    />
                </div>
                <div className="flex flex-1 min-w-0 flex-col justify-between p-3 sm:p-4 gap-2 sm:gap-3">
                    <div>
                        <h3 className="text-foreground text-base font-bold leading-snug line-clamp-2 mb-1.5">{displayName}</h3>
                        <p className="text-muted-foreground text-sm line-clamp-2">
                            {note ?? (exercise.instructions[0] || (isEn ? `Focus on your ${targetLabel} using ${equipmentLabel}.` : `Enfócate en tu ${targetLabel} usando ${equipmentLabel}.`))}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                            <span className="px-2 py-1 rounded-lg bg-secondary text-xs text-muted-foreground font-bold">{targetLabel}</span>
                            <span className="px-2 py-1 rounded-lg bg-secondary text-xs text-muted-foreground font-bold">{equipmentLabel}</span>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-primary" aria-live="polite">{added ? (isEn ? 'Added' : 'Añadido') : ''}</span>
                        {onSave && (
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => onSave()}
                                aria-label={isEn ? 'Assign to a day' : 'Asignar a un día'}
                                title={isEn ? 'Assign to a day' : 'Asignar a un día'}
                                className={`cursor-pointer flex items-center justify-center rounded-full size-11 border transition-colors disabled:opacity-50 ${added ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary hover:bg-primary hover:text-primary-foreground text-foreground border-border'}`}
                            >
                                <span aria-hidden className="material-symbols-outlined !text-xl">{added ? 'check' : 'event_upcoming'}</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="group bg-card border border-border rounded-2xl overflow-hidden transition-colors duration-300 h-full flex flex-col">
            <div className="aspect-video relative overflow-hidden bg-muted">
                <img
                    src={exercise.gifUrl}
                    alt={displayName}
                    className="w-full h-full object-cover sepia-[.12] dark:brightness-90 group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute top-3 right-3 flex gap-2">
                    {onSave && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onSave(); }}
                            disabled={saving}
                            aria-label={isEn ? 'Assign to a day' : 'Asignar a un día'}
                            title={isEn ? 'Assign to a day' : 'Asignar a un día'}
                            className="size-10 rounded-full bg-background/80 backdrop-blur-sm border border-border flex items-center justify-center text-foreground hover:bg-primary hover:text-white hover:border-primary transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                        >
                            <span aria-hidden className="material-symbols-outlined !text-[20px]">{saving ? 'sync' : 'event_upcoming'}</span>
                        </button>
                    )}
                    <div className="size-10 rounded-full bg-background/80 backdrop-blur-sm border border-border flex items-center justify-center text-foreground">
                        <span aria-hidden className="material-symbols-outlined !text-[20px]">play_circle</span>
                    </div>
                </div>
                <div className="absolute bottom-3 left-3 flex gap-1.5">
                    <span className="px-2.5 py-1 rounded-full bg-primary/90 backdrop-blur-sm text-xs font-black text-white">
                        {targetLabel}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-background/90 backdrop-blur-sm text-xs font-black text-foreground">
                        {equipmentLabel}
                    </span>
                </div>
            </div>
            <div className="p-5 flex flex-col flex-1 gap-2">
                <h4 className="text-foreground font-black text-lg tracking-tight group-hover:text-primary transition-colors">
                    {displayName}
                </h4>
                <p className="text-muted-foreground text-xs leading-relaxed line-clamp-2 flex-1">
                    {exercise.instructions[0]}
                </p>
                <div className="mt-2 flex items-center gap-4">
                    <div className="flex items-center gap-1.5 pt-2 border-t border-border w-full">
                        <span className="material-symbols-outlined text-primary !text-[16px]">fitness_center</span>
                        <span className="text-xs font-bold text-muted-foreground">{bodyPartLabel}</span>
                    </div>
                </div>
            </div>
        </div>
    );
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

export const CATEGORY_LABEL = CATEGORY_LABEL_ES;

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

export const INTENSITY_LABEL = INTENSITY_LABEL_ES;

interface VideoCardProps {
    video: WorkoutVideo;
    isPhaseRecommended?: boolean;
    onPlay?: (video: WorkoutVideo) => void;
}

export const VideoCard: React.FC<VideoCardProps> = ({ video, isPhaseRecommended, onPlay }) => {
    const { language } = useLanguage();
    const isEn = language === 'en';
    const intensityMap = isEn ? INTENSITY_LABEL_EN : INTENSITY_LABEL_ES;
    const categoryMap = isEn ? CATEGORY_LABEL_EN : CATEGORY_LABEL_ES;
    const [playingInline, setPlayingInline] = React.useState(false);

    const handlePlayClick = () => {
        if (onPlay) {
            onPlay(video);
        } else {
            setPlayingInline(true);
        }
    };

    return (
        <div className="flex flex-row sm:flex-col gap-3 group bg-card rounded-2xl border border-border p-3 sm:p-3.5 hover:border-primary/40 transition-colors duration-300">
            <div className="relative aspect-video w-32 sm:w-full shrink-0 self-start rounded-2xl overflow-hidden bg-black">
                {playingInline ? (
                    <iframe
                        src={youtubeEmbedUrl(video.videoId, true)}
                        title={video.title}
                        className="absolute inset-0 w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                    />
                ) : (
                    <button
                        type="button"
                        onClick={handlePlayClick}
                        aria-label={isEn ? `Play ${video.title}` : `Reproducir ${video.title}`}
                        className="absolute inset-0 w-full h-full cursor-pointer text-left group/btn"
                    >
                        <img
                            src={youtubeThumbnailUrl(video.videoId)}
                            alt={video.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        {/* Overlay gradient */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                        {/* Phase recommendation badge */}
                        {isPhaseRecommended && (
                            <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 z-10">
                                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-primary/90 text-primary-foreground backdrop-blur-md border border-white/20">
                                    <span aria-hidden className="material-symbols-outlined !text-[13px] max-sm:!hidden">auto_awesome</span>
                                    {isEn ? 'Your phase' : 'Tu fase'}
                                </span>
                            </div>
                        )}

                        {/* Play button */}
                        <div className="absolute inset-0 flex items-center justify-center">
                            <div className="size-8 sm:size-12 rounded-full bg-white/95 text-primary flex items-center justify-center transition-all duration-300 group-hover/btn:scale-110 group-hover/btn:bg-primary group-hover/btn:text-primary-foreground">
                                <span className="material-symbols-outlined !text-2xl ml-0.5">play_arrow</span>
                            </div>
                        </div>

                        {/* Duration and intensity pill */}
                        <div className="absolute bottom-1.5 sm:bottom-2.5 left-1.5 sm:left-2.5 right-1.5 sm:right-2.5 flex items-center justify-between max-sm:justify-end text-white text-xs">
                            <span className={`max-sm:hidden px-2 py-0.5 rounded-md font-semibold backdrop-blur-sm ${
                                video.intensity === 'low'
                                    ? 'bg-leaf/90'
                                    : video.intensity === 'medium'
                                    ? 'bg-sun/90'
                                    : 'bg-bud/90'
                            }`}>
                                {intensityMap[video.intensity]}
                            </span>
                            <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-sm font-medium">
                                <span aria-hidden className="material-symbols-outlined !text-[12px] max-sm:!hidden">schedule</span>
                                {video.durationMinutes} min
                            </span>
                        </div>
                    </button>
                )}
            </div>

            <div className="flex flex-col max-sm:justify-center min-w-0 flex-1 gap-1.5 px-0.5">
                <button
                    type="button"
                    onClick={handlePlayClick}
                    className="text-left text-foreground font-semibold text-sm line-clamp-3 sm:line-clamp-2 leading-snug cursor-pointer group-hover:text-primary transition-colors"
                    title={video.title}
                >
                    {video.title}
                </button>
                <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-1 gap-x-2 text-xs text-muted-foreground mt-0.5">
                    <span className="truncate max-w-[65%] max-sm:max-w-full" title={video.channelName}>{video.channelName}</span>
                    <span className="sm:px-2 sm:py-0.5 sm:rounded-md sm:bg-secondary text-xs font-medium text-foreground/80">
                        {categoryMap[video.category] || video.category}
                        <span className="sm:hidden"> · {isEn ? `${intensityMap[video.intensity].toLowerCase()} intensity` : `intensidad ${intensityMap[video.intensity].toLowerCase()}`}</span>
                    </span>
                </div>
            </div>
        </div>
    );
};

export const VideoModal: React.FC<{
    video: WorkoutVideo | null;
    onClose: () => void;
    onCompleteWorkout?: () => void;
    /** This video is already in today's history. */
    isLogged?: boolean;
}> = ({ video, onClose, onCompleteWorkout, isLogged }) => {
    const { language } = useLanguage();
    const isEn = language === 'en';
    const intensityMap = isEn ? INTENSITY_LABEL_EN : INTENSITY_LABEL_ES;
    const categoryMap = isEn ? CATEGORY_LABEL_EN : CATEGORY_LABEL_ES;

    React.useEffect(() => {
        if (!video) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [video, onClose]);

    if (!video) return null;

    return (
        <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div 
                className="bg-card border border-border rounded-card w-full max-w-4xl overflow-hidden flex flex-col max-h-[94vh] animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-card">
                    <div className="flex items-center gap-3 pr-4 min-w-0">
                        <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                            <span className="material-symbols-outlined !text-lg">play_circle</span>
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-foreground font-bold text-sm sm:text-base truncate">{video.title}</h3>
                            <p className="text-muted-foreground text-xs">{video.channelName} • {categoryMap[video.category] || video.category}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="size-10 rounded-full bg-secondary hover:bg-secondary/80 text-foreground flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        aria-label={isEn ? 'Close video' : 'Cerrar video'}
                    >
                        <span className="material-symbols-outlined !text-lg">close</span>
                    </button>
                </div>

                {/* Video Player */}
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

                {/* Footer info & action */}
                <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 bg-card border-t border-border">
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
            </div>
        </div>
    );
};
