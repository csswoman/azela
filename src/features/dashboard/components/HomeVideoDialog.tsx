'use client';
import React, { useState } from 'react';
import { VideoModal } from '@/features/health/components/RoutinesComponents';
import { useGuest } from '@/hooks/useGuest';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { useLanguage } from '@/i18n/LanguageContext';
import { isVideoLogged, videoLogInput } from '@/lib/exercise/videoLog';
import { localDateString } from '@/hooks/useMedications';
import type { WorkoutVideo } from '@/types/exercises';

/** Plays a recommended video on the home page and lets a signed-in person log it as done. */
const HomeVideoDialog: React.FC<{ video: WorkoutVideo; phase: string | null; onClose: () => void }> = ({ video, phase, onClose }) => {
    const { isGuest } = useGuest();
    const { language } = useLanguage();
    const { logs, saving, loading, addLog } = useWorkoutLogs();
    const [failed, setFailed] = useState(false);
    const [saved, setSaved] = useState(false);
    const complete = async () => {
        if (saving || loading || saved) return;
        setFailed(false);
        try {
            const ok = await addLog(videoLogInput(video, phase));
            setSaved(ok);
            setFailed(!ok);
        }
        catch { setFailed(true); }
    };
    return (
        <VideoModal
            video={video}
            onClose={onClose}
            onCompleteWorkout={isGuest ? undefined : () => void complete()}
            isLogged={saved || isVideoLogged(logs, video, localDateString())}
            error={failed ? (language === 'es' ? 'No se pudo guardar. Inténtalo de nuevo.' : 'Could not save. Try again.') : undefined}
        />
    );
};

export default HomeVideoDialog;
