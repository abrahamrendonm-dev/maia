import { Link } from 'react-router-dom';

// Página festiva de una sola vez (saludo navideño) — no es parte del sistema
// de blog_posts, por eso vive suelta en src/pages en vez de src/pages/blog.
export const SaludoNavideno = () => (
  <div className="min-h-screen bg-gradient-to-b from-[#7A1F2B] via-[#9A2B3A] to-[#0F3D2E] flex flex-col items-center justify-center px-6 py-16 text-center overflow-hidden relative">
    <div className="absolute inset-0 pointer-events-none opacity-20" aria-hidden="true">
      <svg width="100%" height="100%">
        <defs>
          <pattern id="copos" width="80" height="80" patternUnits="userSpaceOnUse">
            <text x="10" y="30" fontSize="24" fill="white">
              ❄
            </text>
            <text x="50" y="65" fontSize="16" fill="white">
              ❄
            </text>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#copos)" />
      </svg>
    </div>

    <div className="relative z-10 max-w-2xl w-full flex flex-col items-center gap-6">
      <span className="text-5xl" aria-hidden="true">
        🎄
      </span>
      <h1 className="font-serif font-bold text-white text-4xl sm:text-5xl leading-tight drop-shadow">
        ¡Feliz Navidad!
      </h1>
      <p className="font-sans text-[#FDE9C8] text-lg max-w-md">
        Un saludo navideño de parte del equipo de Guardiana de la Vida y MAIA para ti y tu familia.
      </p>

      <div className="w-full rounded-3xl overflow-hidden shadow-2xl border-4 border-[#F4C95D] bg-black">
        <video
          src="/saludo-navideno.mp4"
          controls
          autoPlay
          muted
          loop
          playsInline
          className="w-full h-auto block"
        >
          Tu navegador no puede reproducir este video.
        </video>
      </div>

      <Link
        to="/"
        className="font-sans mt-4 text-[#FDE9C8] text-sm font-semibold underline underline-offset-4"
      >
        ← Volver al blog
      </Link>
    </div>
  </div>
);
