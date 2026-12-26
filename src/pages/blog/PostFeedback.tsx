import { useState } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../../services/supabaseClient';

interface PostFeedbackProps {
  postId: string;
}

const storageKey = (postId: string) => `blog_feedback_${postId}`;

const pillClass =
  'px-4 py-2 rounded-full bg-[#FFFDF9] border border-[#D6CFC3] text-[#2D3436] text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50';

export const PostFeedback = ({ postId }: PostFeedbackProps) => {
  const [voted, setVoted] = useState<'up' | 'down' | null>(() => {
    const saved = localStorage.getItem(storageKey(postId));
    return saved === 'up' || saved === 'down' ? saved : null;
  });
  const [sending, setSending] = useState(false);

  const handleVote = async (vote: 'up' | 'down') => {
    if (voted || sending) return;
    setSending(true);

    const { error } = await supabase.from('blog_post_feedback').insert({ post_id: postId, vote });

    setSending(false);

    if (error) {
      toast.error('No se pudo registrar tu opinión', { description: error.message });
      return;
    }

    localStorage.setItem(storageKey(postId), vote);
    setVoted(vote);
    toast.success('¡Gracias por tu opinión!');
  };

  return (
    <div className="font-sans flex flex-wrap items-center gap-3 py-6 border-t border-[#E2D9C8]">
      <span className="text-[15px] font-bold mr-2">¿Te sirvió este artículo?</span>
      <button
        type="button"
        onClick={() => handleVote('up')}
        disabled={sending || voted !== null}
        className={`${pillClass} ${voted === 'up' ? 'bg-[#7A9482]/10 border-[#7A9482] text-[#7A9482]' : ''}`}
      >
        <ThumbsUp size={14} />
        Sí
      </button>
      <button
        type="button"
        onClick={() => handleVote('down')}
        disabled={sending || voted !== null}
        className={`${pillClass} ${voted === 'down' ? 'bg-[#8B5E3C]/10 border-[#8B5E3C] text-[#8B5E3C]' : ''}`}
      >
        <ThumbsDown size={14} />
        No
      </button>
      {voted && <span className="text-xs text-[#8B5E3C]/70 font-medium">Gracias por tu opinión.</span>}
    </div>
  );
};
