import { useEffect, useState } from 'react';
import { supabaseBlogEditor } from '../../services/blogEditorSupabaseClient';
import { type User } from '@supabase/supabase-js';

// Variante de hooks/useAuth.ts que lee la sesión aislada de /blog-editor
// (ver services/blogEditorSupabaseClient.ts) en vez de la sesión de MAIA.
export const useBlogEditorAuth = () => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        supabaseBlogEditor.auth.getSession().then(({ data: { session } }) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        const { data: { subscription } } = supabaseBlogEditor.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user ?? null);
            setLoading(false);
        });

        return () => subscription.unsubscribe();
    }, []);

    return { user, loading };
};
