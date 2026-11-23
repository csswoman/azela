/**
 * English translations and bilingual accessors for programs and routines.
 */

export interface ProgramTranslation {
  nameEn: string;
  descEn: string;
}

export interface RoutineTranslation {
  nameEn: string;
  descEn: string;
}

export const PROGRAM_TRANSLATIONS: Record<string, ProgramTranslation> = {
  'home-bare-minimum': { nameEn: 'Bare Minimum: Micro-Mobility', descEn: '2-to-4 minute micro-routines for sedentary lifestyles, desk work, or low energy days. Relieve tension in your chair, in bed, or standing with zero sweat.' },
  'home-abdomen': { nameEn: 'Abs & Core at Home', descEn: 'Strengthen your core, improve posture, and protect your lower back without equipment.' },
  'home-gluteos': { nameEn: 'Glutes & Hips at Home', descEn: 'Activate and strengthen glutes and hips to support pelvis alignment and tone the lower body.' },
  'home-piernas': { nameEn: 'Strong Legs at Home', descEn: 'Functional training for quads, hamstrings, and calves combining bodyweight and dumbbells.' },
  'home-cardio': { nameEn: 'Cardio & Stamina Fit', descEn: 'Dynamic sessions to elevate your cardiovascular system, boost energy, and rev up metabolism.' },
  'home-pecho': { nameEn: 'Chest & Upper Body at Home', descEn: 'Push exercises with bodyweight, bands, and dumbbells for defined shoulders, chest, and arms.' },
  'home-cuerpo-completo': { nameEn: 'Functional Full Body at Home', descEn: 'Comprehensive sessions combining strength and endurance to engage every muscle group at home.' },
  'home-femenino': { nameEn: 'Gentle Female Toning', descEn: 'Low-impact training with bands and bodyweight, ideal for moderate energy or mild cramps.' },
  'home-pilates': { nameEn: 'Pilates & Body Control', descEn: 'Joint mobility, mindful breathing, deep transverse abdominis activation, and pelvic floor work.' },
  'home-celulitis': { nameEn: 'Firm Legs & Glutes', descEn: 'Circuits designed to boost venous return, stimulate circulation, and tone thighs and glutes.' },
  'home-calentamiento': { nameEn: 'Mobility & Warm-Up', descEn: 'Joint prep routines and muscular activation to train safely and remain injury-free.' },
  'home-hiit': { nameEn: 'Dynamic Home HIIT', descEn: 'Short high-intensity intervals to maximize caloric expenditure and enhance cardiovascular health.' },
  'home-tonificacion': { nameEn: 'Advanced Female Toning', descEn: 'Strength progressions with weights and bands to sculpt glutes, shoulders, and abs with higher intensity.' },
  'home-calistenia': { nameEn: 'Calisthenics & Bodyweight Strength', descEn: 'Master your own bodyweight by developing functional strength, body control, and scapular stability.' },
  'home-adulto-mayor': { nameEn: 'Gentle Mobility & Strength', descEn: 'Safe low-impact exercises focused on joint health, balance, and everyday functional strength.' },
  'home-hombros': { nameEn: 'Shoulders & Scapulae at Home', descEn: 'Designed to improve posture and define shoulders through controlled work with bands and dumbbells.' },
  'home-espalda-avanzada': { nameEn: 'Back & Posture at Home', descEn: 'Focused on lat and scapular muscles to counter desk hours and sculpt an upright, healthy back.' },
  'home-brazos': { nameEn: 'Defined Arms at Home', descEn: 'Biceps and triceps toning with isolation exercises using dumbbells and resistance bands.' },
  'gym-pecho': { nameEn: 'Gym Chest Workout', descEn: 'Build pectoral strength and density by combining free barbells, dumbbells, and cable flyes.' },
  'gym-espalda': { nameEn: 'Gym Back & Lats', descEn: 'Pulling exercises with pulldowns, rows, and deadlifts for a strong, sculpted, and healthy back.' },
  'gym-biceps': { nameEn: 'Gym Biceps', descEn: 'Arm isolation featuring diverse angles, EZ bars, dumbbells, and continuous cable tension.' },
  'gym-triceps': { nameEn: 'Gym Triceps', descEn: 'Comprehensive focus on all three tricep heads for firm, sculpted arms with cables and dips.' },
  'gym-piernas': { nameEn: 'Gym Legs Workout', descEn: 'Complete strength for quads, hamstrings, and adductors combining squats, leg press, and machines.' },
  'gym-gluteos': { nameEn: 'Gym Glute Builder', descEn: 'Top-tier glute hypertrophy and strength program with hip thrusts, Bulgarian split squats, and cables.' },
  'gym-abdominales': { nameEn: 'Gym Core & Abs', descEn: 'Advanced training with decline benches, cables, ab machines, and the ab wheel rollout.' },
  'gym-pantorrillas': { nameEn: 'Gym Calves', descEn: 'Soleus and gastrocnemius stimulation with standing, seated, and hack machine calf raises.' },
  'gym-ppl': { nameEn: 'PPL Split (Push / Pull / Legs)', descEn: 'The classic movement pattern split: Push (chest/shoulders/triceps), Pull (back/biceps), and Legs.' },
  'gym-fullbody': { nameEn: '3-Day Full Body (Gym)', descEn: 'Time-efficient: stimulates the entire body 3 times per week with essential compound lifts.' },
  'gym-upperlower': { nameEn: 'Upper / Lower Split (Gym)', descEn: 'Optimal balance of recovery and volume, alternating upper body and lower body training days.' },
  'gym-fuerza5x5': { nameEn: '5×5 Progressive Strength', descEn: 'Proven method to build pure strength and bone density with 5 sets of 5 reps on foundational lifts.' },
};

export const ROUTINE_TRANSLATIONS: Record<string, RoutineTranslation> = {
  'home-bm-desk': { nameEn: 'Desk Reset (At PC / Chair)', descEn: 'Without leaving your chair or letting go of the mouse for more than 3 minutes. Decompresses neck, wrists, shoulders, and lower back.' },
  'home-bm-bed': { nameEn: 'From Bed (Wake-Up or Sleep)', descEn: 'Done upon waking or before sleeping without leaving the sheets. Releases spinal compression and wakes up joints.' },
  'home-bm-standing': { nameEn: 'Anti-Desk Express (Standing / Wall)', descEn: 'Breaks up hours of sitting. Stimulates venous return in legs and opens tight chest and shoulders.' },
  'home-bm-floor': { nameEn: 'Spine & Lower Back Relief (Floor)', descEn: 'Restorative floor sequence on a rug or mat after a long day of sitting.' },
  'home-abs-r1': { nameEn: 'Abs - Routine 1', descEn: 'Focus on rectus abdominis and oblique stabilization through crunches and side plank.' },
  'home-abs-r2': { nameEn: 'Abs - Routine 2', descEn: 'Targeting the lower abdominal area with leg raises and cross body crunches.' },
  'home-abs-r3': { nameEn: 'Abs - Routine 3', descEn: 'Dynamic core circuit combining flutter kicks, heel touches, and mountain climbers for pace and stamina.' },
  'home-glut-r1': { nameEn: 'Glutes - Routine 1', descEn: 'Activation of gluteus maximus and medius with glute bridges, abductions, and controlled floor kickbacks.' },
  'home-glut-r2': { nameEn: 'Glutes - Routine 2', descEn: 'Unilateral work and pelvic stability incorporating Bulgarian split squats and hip thrusts.' },
  'home-glut-r3': { nameEn: 'Glutes - Routine 3', descEn: 'Compound strength for glutes and hamstrings with Romanian deadlifts and goblet squats.' },
  'home-leg-r1': { nameEn: 'Legs - Routine 1', descEn: 'Adductor and quad development using dumbbell sumo squats and lateral lunges.' },
  'home-leg-r2': { nameEn: 'Legs - Routine 2', descEn: 'Unilateral strength and isometric endurance with step-ups, wall sits, and lunges.' },
  'home-leg-r3': { nameEn: 'Legs - Routine 3', descEn: 'Explosive leg session with Bulgarian split squats, jump squats, and mountain climbers to raise heart rate.' },
  'home-cardio-r1': { nameEn: 'Cardio - Routine 1', descEn: 'Low-to-medium impact cardio with jump rope rhythm, dynamic lunges, and adapted burpees.' },
  'home-cardio-r2': { nameEn: 'Cardio - Routine 2', descEn: 'Cardio and core intervals combining jump squats, crunches, and continuous burpees.' },
  'home-cardio-r3': { nameEn: 'Cardio - Routine 3', descEn: 'Continuous floor and core circuit to burn energy with zero joint impact.' },
  'home-chest-r1': { nameEn: 'Chest - Routine 1', descEn: 'Incline and decline push-up variations to work the chest from different angles.' },
  'home-chest-r2': { nameEn: 'Chest - Routine 2', descEn: 'Adapted wall and kneeling push-ups, ideal for building pushing strength progressively.' },
  'home-chest-r3': { nameEn: 'Chest - Routine 3', descEn: 'Dumbbell and bodyweight training: chest flyes, pullovers, and flat bench presses.' },
  'home-full-r1': { nameEn: 'Full Body - Routine 1', descEn: 'Functional circuit integrating pushing movements, triceps, plank core, and mountain climbers.' },
  'home-full-r2': { nameEn: 'Full Body - Routine 2', descEn: 'Posterior chain and core strengthening with supermans, dead bugs, biceps, and lunges.' },
  'home-full-r3': { nameEn: 'Full Body - Routine 3', descEn: 'Balanced combination of pulling, front plank, legs, and jumps for complete stimulation.' },
  'home-fem-r1': { nameEn: 'Toning - Routine 1', descEn: 'Light activation of glutes, legs, and core with lunges and hip abductions.' },
  'home-fem-r2': { nameEn: 'Toning - Routine 2', descEn: 'Firmness in glutes and core through glute bridges, front plank, and controlled crunches.' },
  'home-fem-r3': { nameEn: 'Toning - Routine 3', descEn: 'Toning arms, shoulders, and back with resistance bands and glute kickbacks.' },
  'home-pilates-r1': { nameEn: 'Pilates - Routine 1 (Connection)', descEn: 'Gentle activation and posture: glute bridges, heel touches, and lunge stretch.' },
  'home-pilates-r2': { nameEn: 'Pilates - Routine 2 (Deep Core)', descEn: 'Core control and alignment with dead bug, front plank, and controlled push-up.' },
  'home-pilates-r3': { nameEn: 'Pilates - Routine 3 (Pelvis & Glutes)', descEn: 'Hip and pelvic stability with single-leg bridges, abductions, and oblique twists.' },
  'home-pilates-r4': { nameEn: 'Pilates - Routine 4 (Resistance Band)', descEn: 'Shoulder strength, posture, and lower back reinforcement with gentle resistance band.' },
  'home-pilates-r5': { nameEn: 'Pilates - Routine 5 (Mobility & Tone)', descEn: 'Thoracic spine mobility, side plank, rows, and cross crunches to tone mindfully.' },
  'home-cel-r1': { nameEn: 'Firm Legs - Routine 1', descEn: 'High-rep circuit to tone quads and calves without joint impact.' },
  'home-cel-r2': { nameEn: 'Firm Legs - Routine 2', descEn: 'Glute and hamstring work with bridges, abductions, and deep goblet squats.' },
  'home-cel-r3': { nameEn: 'Firm Legs - Routine 3', descEn: 'Dynamic intervals with jump squats, jump rope, and kickbacks for circulation.' },
  'home-warm-r1': { nameEn: 'Warm-Up 1 - Joint Mobility & Flexibility', descEn: 'Gentle sequence for neck, thoracic spine, and shoulders to release tension before starting.' },
  'home-warm-r2': { nameEn: 'Warm-Up 2 - Dynamic Muscle Activation', descEn: 'Elevate heart rate with light lunges, jumping jacks, active stretches, and mountain climbers.' },
  'home-hiit-r1': { nameEn: 'HIIT - Routine 1 (Intervals)', descEn: 'High-intensity intervals combining jumping jacks, mountain climbers, and fast lunges.' },
  'home-hiit-r2': { nameEn: 'HIIT - Routine 2 (Explosive)', descEn: 'Maximum explosive expenditure with burpees, jump squats, and scissor kicks.' },
  'home-hiit-r3': { nameEn: 'HIIT - Routine 3 (Core & Cardio)', descEn: 'Short intervals combining continuous jump rope with core stabilization.' },
  'home-toni-r1': { nameEn: 'Weighted Legs & Glutes', descEn: 'Focus on lower body volume and firmness with resistance bands and weighted lunges.' },
  'home-toni-r2': { nameEn: 'Defined Upper Body & Core', descEn: 'Define arms, shoulders, and waist with push-ups, lateral raises, and cross crunches.' },
  'home-cali-r1': { nameEn: 'Calisthenics - Upper Body', descEn: 'Master foundational push and pull movements: push-ups, tricep dips, assisted pull-ups, and planks.' },
  'home-cali-r2': { nameEn: 'Calisthenics - Lower Body & Core', descEn: 'Leg power and core stability with jump squats, lunges, and cross crunches.' },
  'ham-r1': { nameEn: 'Functional Strength - Lower Body', descEn: 'Strengthen knees, hips, and calves with gentle bands to walk with stability and confidence.' },
  'ham-r2': { nameEn: 'Stability, Balance & Core', descEn: 'Safe floor exercises to enhance balance and protect the spinal column.' },
  'ham-r3': { nameEn: 'Gentle Upper Body with Bands', descEn: 'Improve arm and shoulder mobility with low-impact rows and wall push-ups.' },
  'ham-r4': { nameEn: 'Joint Mobility & Flexibility', descEn: 'Gentle stretches for legs, hips, and spine to keep joints free and flexible.' },
  'ham-r5': { nameEn: 'Healthy Full Body', descEn: 'Gentle comprehensive circuit to maintain full-body muscular tone at home.' },
  'home-hombros-1': { nameEn: 'Shoulders - Complete Routine', descEn: 'Comprehensive deltoid workout with overhead press, lateral raises, and front band raises.' },
  'home-espalda-av-1': { nameEn: 'Back & Complete Posture', descEn: 'Scapular alignment and back strength with assisted pull-ups, bent-over rows, and supermans.' },
  'home-brazos-1': { nameEn: 'Arms - Biceps & Triceps', descEn: 'Analytical arm toning combining concentration curls, hammer curls, and tricep dips.' },
  'gym-pecho-r1': { nameEn: 'Chest - Compound Strength', descEn: 'Barbell flat bench press, incline press, and dumbbells to build chest strength and density.' },
  'gym-pecho-r2': { nameEn: 'Chest - Isolation & Shoulders', descEn: 'Dumbbell and cable chest flyes, finishing with shoulder press for a balanced upper body.' },
  'gym-espalda-r1': { nameEn: 'Back - Rows & Deadlifts', descEn: 'Back and posterior chain strength with Romanian deadlifts, cable rows, and controlled pulldowns.' },
  'gym-espalda-r2': { nameEn: 'Back - Lats & Width', descEn: 'Machine lat pulldowns, one-arm dumbbell rows, and barbell rows for a sculpted back.' },
  'gym-biceps-r1': { nameEn: 'Biceps - Strength & Mass', descEn: 'Dumbbell curls, hammer curls, and barbell curls to build arm strength and fullness.' },
  'gym-biceps-r2': { nameEn: 'Biceps - Definition & Detail', descEn: 'Constant cable tension, preacher curls, and Zottman curls to shape the biceps.' },
  'gym-triceps-r1': { nameEn: 'Triceps - Compound Strength', descEn: 'JM presses on barbell, single-arm cable pushdowns, and dumbbell kickbacks for firm arms.' },
  'gym-triceps-r2': { nameEn: 'Triceps - Isolation & Dips', descEn: 'Overhead cable rope extensions and parallel bar dips to carve the triceps.' },
  'gym-piernas-r1': { nameEn: 'Legs - Compound Strength', descEn: 'Barbell squats, weighted lunges, quad extensions, and lying hamstring curls.' },
  'gym-piernas-r2': { nameEn: 'Legs - Machines & Detail', descEn: 'Incline leg press, hack squats, Romanian deadlifts, and adductor machine.' },
  'gym-gluteos-r1': { nameEn: 'Glutes - Strength & Activation', descEn: 'Biomechanical focus on gluteus maximus with barbell hip thrusts, cable kickbacks, and hamstring curls.' },
  'gym-gluteos-r2': { nameEn: 'Glutes - Deadlifts & Squats', descEn: 'Loaded stretch with Bulgarian split squats, dumbbell sumo squats, and Romanian deadlifts.' },
  'gym-abs-r1': { nameEn: 'Abs - Strength & Endurance', descEn: 'Core strength with standing high cable crunches, decline bench, and machine crunches.' },
  'gym-abs-r2': { nameEn: 'Abs - Definition & Control', descEn: 'Captain chair leg raises, ab wheel rollouts, and bench crunches for a flat, firm midsection.' },
  'gym-calves-r1': { nameEn: 'Calves - Volume & Load', descEn: 'Heavy standing, incline press, and seated calf raises to stimulate soleus and gastrocnemius.' },
  'gym-calves-r2': { nameEn: 'Calves - Definition & Tone', descEn: 'Single-leg hack machine, donkey calf raises, and controlled reps for maximum definition.' },
  'gym-ppl-push': { nameEn: 'Push - Chest, Shoulders & Triceps', descEn: 'Complete pushing session with bench press, overhead press, lateral raises, and dips.' },
  'gym-ppl-pull': { nameEn: 'Pull - Back & Biceps', descEn: 'Complete pulling session with pull-ups, heavy rows, and a variety of bicep curls.' },
  'gym-ppl-legs': { nameEn: 'Legs - Quads, Hamstrings & Glutes', descEn: 'Barbell squat, Romanian deadlift, leg extensions, and calf raises.' },
  'gym-fb-r1': { nameEn: 'Full Body A - Base Strength', descEn: 'Barbell squat, bench press, cable row, and military press in one efficient session.' },
  'gym-fb-r2': { nameEn: 'Full Body B - Posterior Chain & Pull', descEn: 'Romanian deadlift, incline bench press, pull-ups, and bicep curls for balanced muscle development.' },
  'gym-ul-upper': { nameEn: 'Upper - Complete Torso', descEn: 'Comprehensive torso workout alternating bench press, dumbbell rows, shoulders, and biceps.' },
  'gym-ul-lower': { nameEn: 'Lower - Legs & Glutes', descEn: 'Heavy squat, Romanian deadlift, leg extensions, and standing calf raises.' },
  'gym-5x5-a': { nameEn: 'Day A - Squat, Bench & Row 5×5', descEn: 'Build foundational strength with 5 sets of 5 reps on squat, bench press, and barbell row.' },
  'gym-5x5-b': { nameEn: 'Day B - Squat, Overhead Press & Deadlift', descEn: 'Squat 5×5, strict military press, and heavy deadlifts to develop power and bone density.' },
};

/** Get localized program name */
export const programDisplayName = (
  program: { id: string; name: string },
  lang: 'es' | 'en' = 'es'
): string => {
  if (lang === 'en' && PROGRAM_TRANSLATIONS[program.id]?.nameEn) {
    return PROGRAM_TRANSLATIONS[program.id].nameEn;
  }
  return program.name;
};

/** Get localized program description */
export const programDisplayDescription = (
  program: { id: string; description: string },
  lang: 'es' | 'en' = 'es'
): string => {
  if (lang === 'en' && PROGRAM_TRANSLATIONS[program.id]?.descEn) {
    return PROGRAM_TRANSLATIONS[program.id].descEn;
  }
  return program.description;
};

/** Get localized routine name */
export const routineDisplayName = (
  routine: { id: string; name: string },
  lang: 'es' | 'en' = 'es'
): string => {
  if (lang === 'en' && ROUTINE_TRANSLATIONS[routine.id]?.nameEn) {
    return ROUTINE_TRANSLATIONS[routine.id].nameEn;
  }
  return routine.name;
};

/** Get localized routine description */
export const routineDisplayDescription = (
  routine: { id: string; description?: string },
  lang: 'es' | 'en' = 'es'
): string => {
  if (lang === 'en' && ROUTINE_TRANSLATIONS[routine.id]?.descEn) {
    return ROUTINE_TRANSLATIONS[routine.id].descEn;
  }
  return routine.description || '';
};
