/** Stand-ins for what needs a session: the landing demo never saves anything. */
export const useGuest = () => ({ isGuest: true, promptSignup: () => {} });
export const useLanguage = () => ({ language: 'es' as const, setLanguage: () => {}, t: {} });
export const supabase = {} as never;
export const useCycleInfo = () => ({ cycleInfo: null });
export const useMedicalReport = () => ({ loading: false, generating: false, error: null, generate: () => {} });
export const useRouter = () => ({ push: () => {} });
export const usePathname = () => '/';
export function SaveVisitObservation({ onCancel }: { onCancel: () => void }) {
  return <p className="text-sm text-foreground">En la app, esto se guarda para tu próxima cita. <button type="button" onClick={onCancel} className="min-h-11 font-semibold text-vino underline underline-offset-4">Entendido</button></p>;
}
