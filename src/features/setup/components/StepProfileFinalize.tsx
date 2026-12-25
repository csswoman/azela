import React from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { onboardingText } from '@/i18n/onboardingText';

interface StepProfileFinalizeProps {
    userName: string;
    setUserName: (name: string) => void;
    profilePic: string;
    onImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const StepProfileFinalize: React.FC<StepProfileFinalizeProps> = ({
    userName,
    setUserName,
    profilePic,
    onImageUpload,
}) => {
    const { language } = useLanguage();
    const text = onboardingText[language].setup.profile;
    return (
        <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-right-4 duration-500">
            <div className="flex flex-col gap-2">
                <h1 className="text-3xl md:text-4xl font-black leading-tight tracking-[-0.033em] text-foreground">{text.title}</h1>
                <p className="text-muted-foreground text-base font-normal leading-normal">{text.subtitle}</p>
            </div>


            <div className="bg-card rounded-xl p-8 border border-border shadow-sm flex flex-col md:flex-row gap-8 items-center md:items-start">
                <div className="flex flex-col items-center gap-3">
                    <div className="relative group">
                        <div
                            className="size-32 rounded-full bg-cover bg-center border-4 border-border shadow-xl"
                            style={{ backgroundImage: `url("${profilePic}")` }}
                        ></div>
                        <label className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                            <span className="material-symbols-outlined text-white text-3xl">photo_camera</span>
                            <input type="file" className="hidden" accept="image/png,image/jpeg,image/webp" onChange={onImageUpload} />
                        </label>
                    </div>
                    <p className="text-sm text-muted-foreground">{text.changePhoto}</p>
                </div>


                <div className="flex-1 w-full flex flex-col gap-6">
                    <div className="flex flex-col gap-2">
                        <label className="text-foreground font-bold text-sm uppercase tracking-wider">{text.displayName}</label>
                        <input
                            type="text"
                            value={userName}
                            onChange={(e) => setUserName(e.target.value)}
                            className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-foreground text-lg focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                            placeholder={text.namePlaceholder}
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="text-foreground font-bold text-sm uppercase tracking-wider">{text.goal}</label>
                        <textarea
                            className="w-full bg-secondary border border-border rounded-xl px-4 py-3 text-foreground text-base focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all h-24 resize-none"
                            placeholder={text.goalPlaceholder}
                        ></textarea>
                    </div>
                </div>
            </div>
        </div>

    );
};
