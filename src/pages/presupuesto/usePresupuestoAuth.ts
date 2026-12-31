import { useEffect, useState } from 'react';
import { supabasePresupuesto } from '../../services/presupuestoSupabaseClient';
import { type User } from '@supabase/supabase-js';

export const usePresupuestoAuth = () => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        supabasePresupuesto.auth.getSession().then(({ data: { session } }) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        const { data: { subscription } } = supabasePresupuesto.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        return () => subscription.unsubscribe();
    }, []);

    return { user, loading };
};
