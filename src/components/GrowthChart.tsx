import { useEffect, useState } from 'react';
import { supabase } from '../services/supabaseClient';

interface Measurement {
    id: string;
    weight_grams: number | null;
    height_cm: number | null;
    measured_at: string;
}

interface Props {
    childId: string;
}

const CHART_WIDTH = 280;
const CHART_HEIGHT = 110;
const PADDING = 18;

const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

// Sparkline a mano (sin librería de gráficas): la app no tenía ninguna
// dependencia de charting y para 2 métricas con pocos puntos no vale la
// pena agregar una — una polilínea SVG simple alcanza.
const Sparkline = ({ values, color }: { values: { value: number; date: string }[]; color: string }) => {
    const min = Math.min(...values.map((v) => v.value));
    const max = Math.max(...values.map((v) => v.value));
    const range = max - min || 1;
    const stepX = (CHART_WIDTH - PADDING * 2) / (values.length - 1);

    const points = values.map((v, i) => ({
        x: PADDING + i * stepX,
        y: PADDING + (CHART_HEIGHT - PADDING * 2) * (1 - (v.value - min) / range),
    }));

    const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

    return (
        <svg width="100%" viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} className="overflow-visible">
            <path d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            {points.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={3.5} fill={color} />
            ))}
        </svg>
    );
};

const MetricBlock = ({
    label,
    unit,
    points,
    color,
}: {
    label: string;
    unit: string;
    points: { value: number; date: string }[];
    color: string;
}) => {
    if (points.length === 0) return null;

    return (
        <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-[#8B5E3C] mb-1">{label}</p>
            {points.length >= 2 ? (
                <>
                    <Sparkline values={points} color={color} />
                    <div className="flex justify-between text-[9px] text-[#8B5E3C]/60 font-medium mt-1">
                        <span>{formatDate(points[0].date)}</span>
                        <span>{formatDate(points[points.length - 1].date)}</span>
                    </div>
                </>
            ) : (
                <p className="text-sm text-[#2D3436] font-bold">
                    {points[0].value} {unit} · {formatDate(points[0].date)}
                </p>
            )}
        </div>
    );
};

export const GrowthChart = ({ childId }: Props) => {
    const [measurements, setMeasurements] = useState<Measurement[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);

        supabase
            .from('growth_measurements')
            .select('id, weight_grams, height_cm, measured_at')
            .eq('child_id', childId)
            .order('measured_at', { ascending: true })
            .then(({ data }) => {
                if (!cancelled) {
                    setMeasurements(data || []);
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [childId]);

    if (loading) {
        return <p className="text-xs text-[#8B5E3C]/60 font-medium text-center py-4">Cargando evolución...</p>;
    }

    const weightPoints = measurements
        .filter((m) => m.weight_grams != null)
        .map((m) => ({ value: Number((m.weight_grams! / 1000).toFixed(2)), date: m.measured_at }));

    const heightPoints = measurements
        .filter((m) => m.height_cm != null)
        .map((m) => ({ value: m.height_cm!, date: m.measured_at }));

    if (weightPoints.length === 0 && heightPoints.length === 0) {
        return (
            <p className="text-xs text-[#8B5E3C]/60 font-medium text-center py-4">
                Aún no hay mediciones registradas. Usa "Crecimiento" para agregar la primera.
            </p>
        );
    }

    return (
        <div className="space-y-5">
            <MetricBlock label="Peso" unit="kg" points={weightPoints} color="#7A9482" />
            <MetricBlock label="Talla" unit="cm" points={heightPoints} color="#8B5E3C" />
        </div>
    );
};
