import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LogOut, Copy, Users } from 'lucide-react';
import { supabasePresupuesto } from '../../services/presupuestoSupabaseClient';
import { usePresupuestoAuth } from './usePresupuestoAuth';
import { PresupuestoOnboarding } from './PresupuestoOnboarding';
import { PresupuestoBudget } from './PresupuestoBudget';

interface PresupuestoProfile {
    id: string;
    onboarding_completed: boolean;
    invite_code: string | null;
    linked_owner_id: string | null;
}

const generarCodigo = () => {
    const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 6 }, () => alfabeto[Math.floor(Math.random() * alfabeto.length)]).join('');
};

export const PresupuestoApp = () => {
    const { user, loading: authLoading } = usePresupuestoAuth();
    const [profile, setProfile] = useState<PresupuestoProfile | null>(null);
    const [loadingProfile, setLoadingProfile] = useState(true);
    const [generandoCodigo, setGenerandoCodigo] = useState(false);

    const cargarPerfil = async () => {
        if (!user) return;
        setLoadingProfile(true);
        const { data } = await supabasePresupuesto
            .from('presupuesto_profiles')
            .select('id, onboarding_completed, invite_code, linked_owner_id')
            .eq('id', user.id)
            .maybeSingle();
        setProfile(data);
        setLoadingProfile(false);
    };

    useEffect(() => { cargarPerfil(); }, [user?.id]);

    const cerrarSesion = async () => {
        await supabasePresupuesto.auth.signOut();
    };

    const generarYCopiarCodigo = async () => {
        if (!user) return;
        setGenerandoCodigo(true);
        let intentos = 0;
        while (intentos < 5) {
            const code = profile?.invite_code || generarCodigo();
            const { error } = await supabasePresupuesto
                .from('presupuesto_profiles')
                .update({ invite_code: code })
                .eq('id', user.id);
            if (!error) {
                setProfile((p) => (p ? { ...p, invite_code: code } : p));
                await navigator.clipboard.writeText(code).catch(() => {});
                toast.success('Código copiado', { description: `Compártelo con tu pareja: ${code}` });
                setGenerandoCodigo(false);
                return;
            }
            if (error.code !== '23505') {
                toast.error('No se pudo generar el código', { description: error.message });
                setGenerandoCodigo(false);
                return;
            }
            intentos += 1;
        }
        toast.error('No se pudo generar un código único, intenta de nuevo');
        setGenerandoCodigo(false);
    };

    if (authLoading || loadingProfile) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#f4f6f3]">
                <p className="text-[#14664a] font-medium italic animate-pulse">Cargando...</p>
            </div>
        );
    }

    if (!user) return null;

    if (!profile || !profile.onboarding_completed) {
        return <PresupuestoOnboarding userId={user.id} onDone={cargarPerfil} />;
    }

    const ownerId = profile.linked_owner_id || profile.id;
    const esDueño = !profile.linked_owner_id;

    return (
        <div className="min-h-screen bg-[#f4f6f3]">
            <header className="bg-white border-b border-[#14664a]/10 px-4 py-3 flex items-center justify-between">
                <span className="font-black text-[#14664a] text-sm tracking-wide">Presupuesto familiar</span>
                <button onClick={cerrarSesion} className="flex items-center gap-1.5 text-xs font-bold text-[#5d6b63] hover:text-red-500">
                    <LogOut size={14} /> Salir
                </button>
            </header>

            <main className="max-w-xl mx-auto p-4 space-y-4">
                {esDueño && (
                    <div className="bg-white border-2 border-[#14664a]/10 rounded-[1.5rem] p-4 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63] flex items-center gap-1.5">
                            <Users size={14} /> Compartir con tu pareja
                        </p>
                        {profile.invite_code ? (
                            <div className="flex items-center gap-2">
                                <span className="flex-1 bg-[#f4f6f3] rounded-xl px-3 py-2 text-center font-black tracking-widest text-[#17231d]">{profile.invite_code}</span>
                                <button onClick={generarYCopiarCodigo} disabled={generandoCodigo} aria-label="Copiar código" className="bg-[#14664a] text-white p-2.5 rounded-xl disabled:opacity-50">
                                    <Copy size={16} />
                                </button>
                            </div>
                        ) : (
                            <button onClick={generarYCopiarCodigo} disabled={generandoCodigo} className="w-full bg-[#14664a] text-white py-2.5 rounded-xl text-xs font-black uppercase tracking-wider disabled:opacity-50">
                                {generandoCodigo ? 'Generando...' : 'Generar código de invitación'}
                            </button>
                        )}
                        <p className="text-[11px] text-[#5d6b63]/80 leading-relaxed">
                            Quien use este código al registrarse verá y editará el mismo presupuesto que tú.
                        </p>
                    </div>
                )}

                <PresupuestoBudget ownerId={ownerId} userId={user.id} />
            </main>
        </div>
    );
};
