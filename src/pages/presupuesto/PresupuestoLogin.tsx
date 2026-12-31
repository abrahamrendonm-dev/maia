import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Mail, Lock, Chrome, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { supabasePresupuesto } from '../../services/presupuestoSupabaseClient';
import { usePresupuestoAuth } from './usePresupuestoAuth';

// Login propio de /presupuesto: cuentas nuevas, sin relación con las de
// MAIA (mamá/pareja/red de apoyo) ni con las de /blog-editor. Aquí sí se
// permite auto-registro, porque cualquier familia puede crear su propio
// presupuesto sin que nadie los dé de alta a mano.
export const PresupuestoLogin = () => {
    const { user, loading: authLoading } = usePresupuestoAuth();
    const [isSignUp, setIsSignUp] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    if (!authLoading && user) {
        return <Navigate to="/presupuesto" replace />;
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        const { error } = isSignUp
            ? await supabasePresupuesto.auth.signUp({ email, password })
            : await supabasePresupuesto.auth.signInWithPassword({ email, password });
        if (error) {
            toast.error(isSignUp ? 'No se pudo crear la cuenta' : 'No se pudo iniciar sesión', { description: error.message });
        } else if (isSignUp) {
            toast.success('Cuenta creada. Si tu proyecto pide confirmar correo, revisa tu bandeja.');
        }
        setLoading(false);
    };

    const handleGoogleLogin = async () => {
        const { error } = await supabasePresupuesto.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: `${window.location.origin}/presupuesto` },
        });
        if (error) toast.error('Error al conectar con Google');
    };

    return (
        <div className="min-h-screen bg-[#f4f6f3] flex items-center justify-center px-4">
            <div className="w-full max-w-md">
                <p className="text-center text-xs font-bold uppercase tracking-widest text-[#5d6b63] mb-2">
                    Guardiana de la Vida
                </p>
                <h1 className="text-center text-xl font-black text-[#14664a] mb-8">Presupuesto familiar</h1>

                <div className="bg-white p-8 rounded-[32px] shadow-sm border border-[#14664a]/10 space-y-4">
                    <div className="flex gap-2 p-1.5 bg-gray-100 rounded-2xl">
                        <button
                            onClick={() => setIsSignUp(false)}
                            className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all ${!isSignUp ? 'bg-white text-[#14664a] shadow-sm' : 'text-gray-400'}`}
                        >
                            Entrar
                        </button>
                        <button
                            onClick={() => setIsSignUp(true)}
                            className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all ${isSignUp ? 'bg-white text-[#14664a] shadow-sm' : 'text-gray-400'}`}
                        >
                            Crear cuenta
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="relative">
                            <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="email"
                                required
                                placeholder="Correo electrónico"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-gray-50 border border-gray-200"
                            />
                        </div>
                        <div className="relative">
                            <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="password"
                                required
                                minLength={6}
                                placeholder="Tu contraseña"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-gray-50 border border-gray-200"
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full flex items-center justify-center gap-2 bg-[#14664a] text-white font-bold py-3 rounded-2xl disabled:opacity-50"
                        >
                            {loading ? 'Cargando...' : isSignUp ? 'Crear cuenta' : 'Ingresar'} <ArrowRight size={18} />
                        </button>

                        <div className="flex items-center gap-3 py-1 text-xs font-semibold text-gray-400">
                            <span className="flex-1 border-t border-gray-200" />
                            O
                            <span className="flex-1 border-t border-gray-200" />
                        </div>

                        <button
                            type="button"
                            onClick={handleGoogleLogin}
                            className="w-full flex items-center justify-center gap-2 border border-gray-200 py-3 rounded-2xl font-semibold"
                        >
                            <Chrome size={18} className="text-blue-500" />
                            Google
                        </button>
                    </form>
                </div>

                <p className="text-center text-[11px] text-gray-400 leading-relaxed px-10 mt-6">
                    Esta cuenta es independiente de tu cuenta de MAIA: úsala solo para el presupuesto familiar.
                </p>
            </div>
        </div>
    );
};
