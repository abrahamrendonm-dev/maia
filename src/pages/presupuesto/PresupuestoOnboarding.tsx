import { useState } from 'react';
import { Users, Key, ArrowRight, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';
import { supabasePresupuesto } from '../../services/presupuestoSupabaseClient';

interface Props {
    userId: string;
    onDone: () => void;
}

// Primera vez en /presupuesto: o empiezas tu propio presupuesto (tu cuenta
// es la "raíz"), o te vinculas al de alguien más con un código — mismo
// espíritu que el token familiar de MAIA, pero en el mundo aparte de
// /presupuesto (tabla presupuesto_profiles, no profiles).
export const PresupuestoOnboarding = ({ userId, onDone }: Props) => {
    const [mode, setMode] = useState<'elegir' | 'codigo'>('elegir');
    const [codigo, setCodigo] = useState('');
    const [loading, setLoading] = useState(false);

    const empezarPropio = async () => {
        setLoading(true);
        const { error } = await supabasePresupuesto
            .from('presupuesto_profiles')
            .upsert({ id: userId, onboarding_completed: true });
        setLoading(false);
        if (error) {
            toast.error('No se pudo continuar', { description: error.message });
            return;
        }
        onDone();
    };

    const vincularConCodigo = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!codigo.trim()) return;
        setLoading(true);
        const { error } = await supabasePresupuesto.rpc('presupuesto_link_with_code', { p_code: codigo.trim() });
        setLoading(false);
        if (error) {
            toast.error('No se pudo vincular', { description: error.message });
            return;
        }
        toast.success('¡Vinculado! Ahora comparten el mismo presupuesto.');
        onDone();
    };

    return (
        <div className="min-h-screen bg-[#f4f6f3] flex items-center justify-center px-4">
            <div className="w-full max-w-md bg-white p-8 rounded-[32px] shadow-sm border border-[#14664a]/10 space-y-5">
                <h1 className="text-xl font-black text-[#14664a] text-center">¿Primera vez aquí?</h1>

                {mode === 'elegir' && (
                    <div className="space-y-3">
                        <button
                            onClick={empezarPropio}
                            disabled={loading}
                            className="w-full bg-[#14664a] text-white p-4 rounded-2xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            Empezar mi propio presupuesto <ArrowRight size={18} />
                        </button>
                        <button
                            onClick={() => setMode('codigo')}
                            className="w-full border-2 border-gray-200 p-4 rounded-2xl font-bold text-[#17231d] flex items-center justify-center gap-2"
                        >
                            <Key size={18} /> Tengo un código de invitación
                        </button>
                        <p className="text-[11px] text-gray-400 text-center leading-relaxed px-4">
                            Si tu pareja ya tiene un presupuesto creado, pídele su código para ver y editar lo mismo que ella.
                        </p>
                    </div>
                )}

                {mode === 'codigo' && (
                    <form onSubmit={vincularConCodigo} className="space-y-3">
                        <label className="block">
                            <span className="text-xs font-bold text-gray-500 flex items-center gap-1.5 mb-1">
                                <Users size={14} /> Código de tu pareja
                            </span>
                            <input
                                value={codigo}
                                onChange={(e) => setCodigo(e.target.value)}
                                placeholder="Ej. 4F2A9C"
                                required
                                className="w-full p-4 rounded-2xl bg-gray-50 border border-gray-200 text-center font-black tracking-widest uppercase"
                            />
                        </label>
                        <div className="flex gap-2">
                            <button type="button" onClick={() => setMode('elegir')} className="px-4 rounded-2xl border-2 border-gray-200 font-bold text-gray-500">
                                Atrás
                            </button>
                            <button
                                type="submit"
                                disabled={loading}
                                className="flex-1 bg-[#14664a] text-white p-4 rounded-2xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {loading ? 'Vinculando...' : 'Vincular'} <CheckCircle size={18} />
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};
