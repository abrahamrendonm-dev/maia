import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { usePresupuestoAuth } from './usePresupuestoAuth';

interface Props {
    children: ReactNode;
}

// A diferencia de /blog-editor (que exige role='editor'), cualquier cuenta
// de /presupuesto autenticada puede entrar: no hay rol especial, es una app
// de uso familiar abierta a quien se registre ahí.
export const RequirePresupuesto = ({ children }: Props) => {
    const { user, loading } = usePresupuestoAuth();

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#f4f6f3]">
                <p className="text-[#14664a] font-medium italic animate-pulse">Verificando acceso...</p>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/presupuesto/login" replace />;
    }

    return <>{children}</>;
};
