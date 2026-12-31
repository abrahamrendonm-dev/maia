import { useEffect, useMemo, useState } from 'react';
import { supabasePresupuesto } from '../../services/presupuestoSupabaseClient';
import { toast } from 'sonner';
import {
    Wallet,
    PiggyBank,
    Fuel,
    ShoppingCart,
    Receipt,
    Search,
    Download,
    Trash2,
    Pencil,
    Settings,
    Plus,
} from 'lucide-react';

interface Props {
    ownerId: string;
    userId: string;
}

interface Movement {
    id: string;
    tipo: 'compra' | 'gasolina';
    fecha: string;
    tienda: string | null;
    producto: string;
    categoria: string | null;
    cantidad: number;
    unidad: string;
    precio_unit: number;
    total: number;
    km: number | null;
    cuenta: string | null;
}

interface FixedExpense {
    id: string;
    nombre: string;
    dia: number;
    monto: number;
    cada: number;
    mes_inicio: string;
}

interface FixedPayment {
    fijo_id: string;
    mes: string;
    monto: number;
    fecha: string;
}

interface Income {
    quincena: string;
    monto: number;
}

interface CustomOption {
    id: string;
    tipo: 'tienda' | 'categoria' | 'cuenta';
    nombre: string;
}

interface AccountCheck {
    quincena: string;
    cuenta: string;
    monto: number;
}

const TIENDAS = ['Walmart', 'Bodega Aurrera', "Sam's Club", 'Soriana', 'Chedraui', 'La Comer', 'Costco', 'Mercado', 'Otra'];
const CATS = ['Despensa', 'Frutas y verduras', 'Carnes', 'Lácteos', 'Limpieza', 'Higiene', 'Bebés y niños', 'Gasolina', 'Salidas familiares', 'Fugas', 'Regalos', 'Vestimenta', 'Otros'];
const UNIDADES = ['pza', 'kg', 'g', 'l', 'ml', 'paquete'];
const CUENTAS = ['Efectivo', 'Débito', 'Crédito', 'Transferencia', 'Otra'];

const money = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n || 0);
const hoy = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const difMeses = (a: string, b: string) => (+a.slice(0, 4) * 12 + +a.slice(5)) - (+b.slice(0, 4) * 12 + +b.slice(5));
// Los inputs de dinero son de texto (no type="number") porque en MX es común
// escribir miles con coma ("12,800"); un <input type="number"> rechaza la
// coma y vacía el valor. Aquí la coma se trata como separador de miles.
const limpiarMonto = (raw: string) => {
    const limpio = raw.replace(/,/g, '').replace(/[^0-9.]/g, '');
    const partes = limpio.split('.');
    return partes.length > 2 ? `${partes[0]}.${partes.slice(1).join('')}` : limpio;
};

const TABS = [
    { id: 'resumen', label: 'Resumen', icon: PiggyBank },
    { id: 'movimientos', label: 'Movimientos', icon: ShoppingCart },
    { id: 'fijos', label: 'Fijos', icon: Receipt },
    { id: 'historial', label: 'Historial', icon: Search },
    { id: 'catalogos', label: 'Catálogos', icon: Settings },
] as const;
type TabId = (typeof TABS)[number]['id'];

const emptyMovForm = () => ({
    tipo: 'compra' as 'compra' | 'gasolina',
    fecha: hoy(),
    tienda: TIENDAS[0],
    producto: '',
    categoria: CATS[0],
    cantidad: '1',
    unidad: 'pza',
    precio_unit: '',
    total: '',
    km: '',
    cuenta: CUENTAS[0],
});

const emptyFijoForm = () => ({
    id: '',
    nombre: '',
    dia: '1',
    monto: '',
    cada: '1',
    mes_inicio: hoy().slice(0, 7),
});

// Barra horizontal a mano, mismo criterio que el Sparkline de GrowthChart:
// sin librería de charting, una sola serie por valor y el monto exacto
// siempre visible como texto (no depende de hover para leerse).
const BarRow = ({ label, value, max }: { label: string; value: number; max: number }) => {
    const pct = max > 0 && value > 0 ? Math.max((value / max) * 100, 3) : 0;
    return (
        <div className="space-y-1">
            <div className="flex justify-between gap-2 text-sm">
                <span className="text-[#17231d] font-medium truncate">{label}</span>
                <span className="font-bold text-[#17231d] shrink-0">{money(value)}</span>
            </div>
            <div className="h-2 rounded-full bg-[#f4f6f3] overflow-hidden">
                <div className="h-full rounded-full bg-[#14664a]" style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
};

export const PresupuestoBudget = ({ ownerId, userId }: Props) => {
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState<TabId>('resumen');

    const [movements, setMovements] = useState<Movement[]>([]);
    const [fixed, setFixed] = useState<FixedExpense[]>([]);
    const [payments, setPayments] = useState<FixedPayment[]>([]);
    const [income, setIncome] = useState<Income[]>([]);
    const [customOptions, setCustomOptions] = useState<CustomOption[]>([]);
    const [nuevaTienda, setNuevaTienda] = useState('');
    const [nuevaCategoria, setNuevaCategoria] = useState('');
    const [nuevaCuenta, setNuevaCuenta] = useState('');
    const [savingCatalogo, setSavingCatalogo] = useState(false);

    const [accountChecks, setAccountChecks] = useState<AccountCheck[]>([]);
    const [corte, setCorte] = useState<Record<string, string>>({});
    const [savingCorte, setSavingCorte] = useState(false);

    const [mes, setMes] = useState(hoy().slice(0, 7));
    const [mitad, setMitad] = useState<'1' | '2'>(+hoy().slice(8) <= 15 ? '1' : '2');

    const [movForm, setMovForm] = useState(emptyMovForm());
    const [savingMov, setSavingMov] = useState(false);
    const [ingresoInput, setIngresoInput] = useState('');
    const [savingIngreso, setSavingIngreso] = useState(false);

    const [fijoForm, setFijoForm] = useState(emptyFijoForm());
    const [savingFijo, setSavingFijo] = useState(false);

    const [buscar, setBuscar] = useState('');

    const cargar = async () => {
        setLoading(true);
        const [movs, fijos, pagos, ingresos, opciones, cortes] = await Promise.all([
            supabasePresupuesto.from('budget_movements').select('*').eq('owner_id', ownerId).order('fecha', { ascending: false }),
            supabasePresupuesto.from('budget_fixed_expenses').select('*').eq('owner_id', ownerId).order('dia', { ascending: true }),
            supabasePresupuesto.from('budget_fixed_payments').select('*, budget_fixed_expenses!inner(owner_id)').eq('budget_fixed_expenses.owner_id', ownerId),
            supabasePresupuesto.from('budget_income').select('*').eq('owner_id', ownerId),
            supabasePresupuesto.from('budget_custom_options').select('*').eq('owner_id', ownerId).order('nombre', { ascending: true }),
            supabasePresupuesto.from('budget_account_checks').select('*').eq('owner_id', ownerId),
        ]);
        setMovements(movs.data || []);
        setFixed(fijos.data || []);
        setPayments(pagos.data || []);
        setIncome(ingresos.data || []);
        setCustomOptions(opciones.data || []);
        setAccountChecks(cortes.data || []);
        setLoading(false);
    };

    useEffect(() => { cargar(); }, [ownerId]);

    const tiendasDisponibles = useMemo(
        () => [...TIENDAS.slice(0, -1), ...customOptions.filter((o) => o.tipo === 'tienda').map((o) => o.nombre), TIENDAS[TIENDAS.length - 1]],
        [customOptions],
    );
    const categoriasDisponibles = useMemo(
        () => [...CATS.slice(0, -1), ...customOptions.filter((o) => o.tipo === 'categoria').map((o) => o.nombre), CATS[CATS.length - 1]],
        [customOptions],
    );
    const cuentasDisponibles = useMemo(
        () => [...CUENTAS.slice(0, -1), ...customOptions.filter((o) => o.tipo === 'cuenta').map((o) => o.nombre), CUENTAS[CUENTAS.length - 1]],
        [customOptions],
    );

    const NOMBRE_TIPO = { tienda: 'Tienda', categoria: 'Categoría', cuenta: 'Cuenta' } as const;
    const SETTER_TIPO = { tienda: setNuevaTienda, categoria: setNuevaCategoria, cuenta: setNuevaCuenta } as const;

    const agregarOpcion = async (tipo: 'tienda' | 'categoria' | 'cuenta', nombre: string) => {
        const limpio = nombre.trim();
        if (!limpio) return;
        setSavingCatalogo(true);
        const { error } = await supabasePresupuesto.from('budget_custom_options').insert({ owner_id: ownerId, tipo, nombre: limpio });
        setSavingCatalogo(false);
        if (error) {
            toast.error(error.code === '23505' ? 'Ya existe en la lista' : 'No se pudo agregar', { description: error.code === '23505' ? undefined : error.message });
            return;
        }
        SETTER_TIPO[tipo]('');
        toast.success(`${NOMBRE_TIPO[tipo]} agregada`);
        await cargar();
    };

    const borrarOpcion = async (id: string) => {
        const { error } = await supabasePresupuesto.from('budget_custom_options').delete().eq('id', id);
        if (error) { toast.error('No se pudo borrar', { description: error.message }); return; }
        await cargar();
    };

    const key = `${mes}-${mitad}`;
    const enQ = (fecha: string) => fecha.startsWith(mes) && (mitad === '1') === (+fecha.slice(8, 10) <= 15);

    const movsQ = useMemo(() => movements.filter((m) => enQ(m.fecha)), [movements, mes, mitad]);
    const fijosQ = useMemo(
        () =>
            fixed
                .filter((f) => { const d = difMeses(mes, f.mes_inicio); return d >= 0 && d % f.cada === 0 && (mitad === '1') === (f.dia <= 15); })
                .map((f) => ({ ...f, pago: payments.find((p) => p.fijo_id === f.id && p.mes === mes) })),
        [fixed, payments, mes, mitad],
    );

    useEffect(() => {
        const ing = income.find((i) => i.quincena === key);
        const prev = income.filter((i) => i.quincena < key).sort((a, b) => b.quincena.localeCompare(a.quincena))[0];
        setIngresoInput(ing ? String(ing.monto) : prev ? String(prev.monto) : '');
    }, [key, income]);

    const cuentasParaCorte = useMemo(() => cuentasDisponibles.slice(0, -1), [cuentasDisponibles]);

    useEffect(() => {
        const deEstaQuincena = accountChecks.filter((c) => c.quincena === key);
        const mapa: Record<string, string> = {};
        cuentasParaCorte.forEach((c) => {
            const registrado = deEstaQuincena.find((x) => x.cuenta === c);
            mapa[c] = registrado ? String(registrado.monto) : '';
        });
        setCorte(mapa);
    }, [key, accountChecks, cuentasParaCorte]);

    const ingresoActual = income.find((i) => i.quincena === key)?.monto ?? 0;
    const variable = movsQ.reduce((s, m) => s + m.total, 0);
    const pagado = fijosQ.reduce((s, f) => s + (f.pago?.monto ?? 0), 0);
    const pendiente = fijosQ.reduce((s, f) => s + (f.pago ? 0 : f.monto), 0);
    const libre = ingresoActual - variable - pagado - pendiente;

    const totalContado = useMemo(
        () => cuentasParaCorte.reduce((s, c) => s + (Number(corte[c]) || 0), 0),
        [corte, cuentasParaCorte],
    );
    const diferenciaCorte = totalContado - libre;

    const guardarCorte = async () => {
        setSavingCorte(true);
        const filas = cuentasParaCorte.map((c) => ({ owner_id: ownerId, quincena: key, cuenta: c, monto: Number(corte[c]) || 0 }));
        const { error } = await supabasePresupuesto.from('budget_account_checks').upsert(filas);
        setSavingCorte(false);
        if (error) { toast.error('No se pudo guardar el conteo', { description: error.message }); return; }
        toast.success('Conteo guardado');
        await cargar();
    };

    const porCategoria = useMemo(() => {
        const cat: Record<string, number> = {};
        movsQ.forEach((m) => { const c = m.categoria || 'Otros'; cat[c] = (cat[c] || 0) + m.total; });
        if (pagado) cat['Gastos fijos'] = pagado;
        return Object.entries(cat).sort((a, b) => b[1] - a[1]);
    }, [movsQ, pagado]);

    const porTienda = useMemo(() => {
        const t: Record<string, number> = {};
        movsQ.forEach((m) => { const k = m.tienda || 'Sin tienda'; t[k] = (t[k] || 0) + m.total; });
        return Object.entries(t).sort((a, b) => b[1] - a[1]);
    }, [movsQ]);

    const porCuenta = useMemo(() => {
        const c: Record<string, number> = {};
        movsQ.forEach((m) => { const k = m.cuenta || 'Sin especificar'; c[k] = (c[k] || 0) + m.total; });
        return Object.entries(c).sort((a, b) => b[1] - a[1]);
    }, [movsQ]);

    const guardarIngreso = async () => {
        setSavingIngreso(true);
        const { error } = await supabasePresupuesto.from('budget_income').upsert({ owner_id: ownerId, quincena: key, monto: Number(ingresoInput) || 0 });
        setSavingIngreso(false);
        if (error) { toast.error('No se pudo guardar el ingreso', { description: error.message }); return; }
        toast.success('Ingreso guardado');
        await cargar();
    };

    const onMovFormChange = (patch: Partial<ReturnType<typeof emptyMovForm>>) => {
        setMovForm((prev) => {
            const next = { ...prev, ...patch };
            if ('cantidad' in patch || 'precio_unit' in patch) {
                next.total = ((Number(next.cantidad) || 0) * (Number(next.precio_unit) || 0)).toFixed(2);
            }
            return next;
        });
    };

    const guardarMovimiento = async () => {
        if (!movForm.producto.trim()) { toast.error('Falta el nombre del producto'); return; }
        setSavingMov(true);
        const { error } = await supabasePresupuesto.from('budget_movements').insert({
            owner_id: ownerId,
            created_by: userId,
            tipo: movForm.tipo,
            fecha: movForm.fecha,
            tienda: movForm.tienda,
            producto: movForm.producto.trim(),
            categoria: movForm.categoria,
            cantidad: Number(movForm.cantidad) || 1,
            unidad: movForm.unidad,
            precio_unit: Number(movForm.precio_unit) || 0,
            total: Number(movForm.total) || 0,
            km: movForm.km ? Number(movForm.km) : null,
            cuenta: movForm.cuenta,
        });
        setSavingMov(false);
        if (error) { toast.error('No se pudo guardar', { description: error.message }); return; }
        setMes(movForm.fecha.slice(0, 7));
        setMitad(+movForm.fecha.slice(8, 10) <= 15 ? '1' : '2');
        setMovForm({ ...emptyMovForm(), fecha: movForm.fecha, tipo: movForm.tipo, tienda: movForm.tienda, cuenta: movForm.cuenta });
        toast.success(movForm.tipo === 'gasolina' ? 'Carga de gasolina guardada' : 'Compra guardada');
        await cargar();
    };

    const borrarMovimiento = async (id: string) => {
        if (!confirm('¿Borrar esta partida?')) return;
        const { error } = await supabasePresupuesto.from('budget_movements').delete().eq('id', id);
        if (error) { toast.error('No se pudo borrar', { description: error.message }); return; }
        await cargar();
    };

    const marcarPago = async (fijo: FixedExpense & { pago?: FixedPayment }, monto: number, pagado: boolean) => {
        if (pagado) {
            const { error } = await supabasePresupuesto.from('budget_fixed_payments').upsert({ fijo_id: fijo.id, mes, monto, fecha: hoy() });
            if (error) { toast.error('No se pudo marcar como pagado', { description: error.message }); return; }
        } else {
            const { error } = await supabasePresupuesto.from('budget_fixed_payments').delete().eq('fijo_id', fijo.id).eq('mes', mes);
            if (error) { toast.error('No se pudo desmarcar', { description: error.message }); return; }
        }
        await cargar();
    };

    const guardarFijo = async () => {
        if (!fijoForm.nombre.trim()) { toast.error('Falta el nombre'); return; }
        setSavingFijo(true);
        const payload = {
            owner_id: ownerId,
            nombre: fijoForm.nombre.trim(),
            dia: Math.max(1, Math.min(31, Number(fijoForm.dia) || 1)),
            monto: Number(fijoForm.monto) || 0,
            cada: Number(fijoForm.cada) === 2 ? 2 : 1,
            mes_inicio: /^\d{4}-\d{2}$/.test(fijoForm.mes_inicio) ? fijoForm.mes_inicio : hoy().slice(0, 7),
        };
        const { error } = fijoForm.id
            ? await supabasePresupuesto.from('budget_fixed_expenses').update(payload).eq('id', fijoForm.id)
            : await supabasePresupuesto.from('budget_fixed_expenses').insert(payload);
        setSavingFijo(false);
        if (error) { toast.error('No se pudo guardar', { description: error.message }); return; }
        setFijoForm(emptyFijoForm());
        toast.success('Gasto fijo guardado');
        await cargar();
    };

    const editarFijo = (f: FixedExpense) => {
        setFijoForm({ id: f.id, nombre: f.nombre, dia: String(f.dia), monto: String(f.monto), cada: String(f.cada), mes_inicio: f.mes_inicio });
    };

    const borrarFijo = async (id: string) => {
        if (!confirm('¿Borrar este gasto fijo y su historial de pagos?')) return;
        const { error } = await supabasePresupuesto.from('budget_fixed_expenses').delete().eq('id', id);
        if (error) { toast.error('No se pudo borrar', { description: error.message }); return; }
        await cargar();
    };

    const historial = useMemo(() => {
        const t = buscar.toLowerCase();
        return movements.filter((m) => (t ? `${m.producto} ${m.tienda ?? ''} ${m.categoria ?? ''}`.toLowerCase().includes(t) : enQ(m.fecha))).slice(0, 300);
    }, [movements, buscar, mes, mitad]);

    const descargarCSV = () => {
        const k: (keyof Movement)[] = ['fecha', 'tipo', 'tienda', 'producto', 'categoria', 'cantidad', 'unidad', 'precio_unit', 'total', 'km', 'cuenta'];
        const celda = (v: unknown) => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
        const csv = [k.join(','), ...movements.map((m) => k.map((c) => celda(m[c])).join(','))].join('\r\n');
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })), download: 'presupuesto.csv' });
        a.click();
        URL.revokeObjectURL(a.href);
    };

    if (loading) {
        return <p className="text-xs text-[#5d6b63] font-medium text-center py-10 animate-pulse">Cargando presupuesto...</p>;
    }

    return (
        <div className="space-y-5 animate-in fade-in duration-500">
            <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-[#f4f6f3] rounded-2xl flex items-center justify-center text-[#14664a]">
                    <Wallet size={24} />
                </div>
                <div>
                    <h2 className="font-black text-[#17231d] text-lg leading-tight">Presupuesto familiar</h2>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[#5d6b63]">Quincena {mes}-{mitad}</p>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Mes</span>
                    <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="w-full mt-1 bg-white border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm text-[#17231d]" />
                </label>
                <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Quincena</span>
                    <select value={mitad} onChange={(e) => setMitad(e.target.value as '1' | '2')} className="w-full mt-1 bg-white border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm text-[#17231d]">
                        <option value="1">Del 1 al 15</option>
                        <option value="2">Del 16 a fin de mes</option>
                    </select>
                </label>
            </div>

            <nav className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                {TABS.map(({ id, label, icon: Icon }) => (
                    <button
                        key={id}
                        onClick={() => setTab(id)}
                        className={`px-4 py-2 text-xs font-bold rounded-2xl border-2 shrink-0 flex items-center gap-1.5 transition-all active:scale-95 ${tab === id ? 'bg-[#14664a] text-white border-[#14664a]' : 'bg-white text-[#17231d] border-[#f4f6f3]'}`}
                    >
                        <Icon size={14} /> {label}
                    </button>
                ))}
            </nav>

            {tab === 'resumen' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        {[
                            ['Ingreso', ingresoActual],
                            ['Gastado', variable + pagado],
                            ['Fijos pendientes', pendiente],
                            ['Disponible', libre],
                        ].map(([t, v]) => (
                            <div key={t as string} className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">{t}</p>
                                <p className={`text-lg font-black ${(v as number) < 0 ? 'text-red-500' : 'text-[#17231d]'}`}>{money(v as number)}</p>
                            </div>
                        ))}
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Ingreso de esta quincena</p>
                        <div className="flex gap-2">
                            <input type="text" inputMode="decimal" value={ingresoInput} onChange={(e) => setIngresoInput(limpiarMonto(e.target.value))} className="flex-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                            <button onClick={guardarIngreso} disabled={savingIngreso} className="bg-[#14664a] text-white px-4 rounded-xl text-xs font-black uppercase tracking-wider disabled:opacity-50">Guardar</button>
                        </div>
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4 space-y-3">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">¿Dónde está lo disponible?</p>
                            <p className="text-[11px] text-[#5d6b63]/70 leading-relaxed mt-0.5">
                                Cuenta cuánto hay de verdad en cada cuenta y compáralo contra el disponible calculado ({money(libre)}).
                            </p>
                        </div>
                        {cuentasParaCorte.map((c) => (
                            <div key={c} className="flex items-center gap-2">
                                <span className="flex-1 text-sm font-medium text-[#17231d]">{c}</span>
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    value={corte[c] ?? ''}
                                    onChange={(e) => setCorte((p) => ({ ...p, [c]: limpiarMonto(e.target.value) }))}
                                    placeholder="0.00"
                                    className="w-28 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm text-right"
                                />
                            </div>
                        ))}
                        <button onClick={guardarCorte} disabled={savingCorte} className="w-full bg-[#14664a] text-white py-2.5 rounded-xl text-xs font-black uppercase tracking-wider disabled:opacity-50">
                            {savingCorte ? 'Guardando...' : 'Guardar conteo'}
                        </button>
                        <div className="pt-2 border-t border-[#f4f6f3] space-y-1">
                            <div className="flex justify-between text-sm">
                                <span className="text-[#5d6b63] font-medium">Contado</span>
                                <span className="font-bold text-[#17231d]">{money(totalContado)}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-[#5d6b63] font-medium">Disponible calculado</span>
                                <span className="font-bold text-[#17231d]">{money(libre)}</span>
                            </div>
                            <div className={`flex justify-between text-sm font-black ${diferenciaCorte !== 0 ? 'text-red-500' : 'text-[#14664a]'}`}>
                                <span>Diferencia</span>
                                <span>{money(diferenciaCorte)}</span>
                            </div>
                        </div>
                        {diferenciaCorte !== 0 && (
                            <p className="text-[11px] text-red-500 leading-relaxed">
                                {diferenciaCorte < 0
                                    ? 'Falta dinero: lo contado es menor a lo que debería haber. Revisa si hay un gasto sin registrar.'
                                    : 'Sobra dinero contado respecto a lo calculado: revisa si falta registrar un ingreso.'}
                            </p>
                        )}
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63] mb-3">Gasto por categoría</p>
                        {porCategoria.length === 0 ? (
                            <p className="text-xs text-[#5d6b63]/70">Sin gastos en esta quincena.</p>
                        ) : (
                            <div className="space-y-3">
                                {porCategoria.map(([c, v]) => (
                                    <BarRow key={c} label={c} value={v} max={porCategoria[0][1]} />
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63] mb-3">Gasto por tienda</p>
                        {porTienda.length === 0 ? (
                            <p className="text-xs text-[#5d6b63]/70">Sin gastos en esta quincena.</p>
                        ) : (
                            <div className="space-y-3">
                                {porTienda.map(([t, v]) => (
                                    <BarRow key={t} label={t} value={v} max={porTienda[0][1]} />
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63] mb-3">Gasto por cuenta</p>
                        {porCuenta.length === 0 ? (
                            <p className="text-xs text-[#5d6b63]/70">Sin gastos en esta quincena.</p>
                        ) : (
                            <div className="space-y-3">
                                {porCuenta.map(([c, v]) => (
                                    <BarRow key={c} label={c} value={v} max={porCuenta[0][1]} />
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {tab === 'movimientos' && (
                <div className="space-y-4">
                    <div className="flex gap-2">
                        <button onClick={() => onMovFormChange({ tipo: 'compra', categoria: categoriasDisponibles[0], unidad: 'pza' })} className={`flex-1 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 ${movForm.tipo === 'compra' ? 'bg-[#14664a] text-white' : 'bg-white border-2 border-[#f4f6f3] text-[#17231d]'}`}>
                            <ShoppingCart size={14} /> Compra
                        </button>
                        <button onClick={() => onMovFormChange({ tipo: 'gasolina', producto: 'Gasolina', categoria: 'Gasolina', unidad: 'l' })} className={`flex-1 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 ${movForm.tipo === 'gasolina' ? 'bg-[#14664a] text-white' : 'bg-white border-2 border-[#f4f6f3] text-[#17231d]'}`}>
                            <Fuel size={14} /> Gasolina
                        </button>
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4 space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Fecha</span>
                                <input type="date" value={movForm.fecha} onChange={(e) => onMovFormChange({ fecha: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                            </label>
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">{movForm.tipo === 'gasolina' ? 'Gasolinera' : 'Tienda'}</span>
                                {movForm.tipo === 'gasolina' ? (
                                    <input value={movForm.tienda} onChange={(e) => onMovFormChange({ tienda: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                                ) : (
                                    <select value={movForm.tienda} onChange={(e) => onMovFormChange({ tienda: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm">
                                        {tiendasDisponibles.map((t) => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                )}
                            </label>
                        </div>

                        <label className="block">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">¿Cómo pagaste?</span>
                            <select value={movForm.cuenta} onChange={(e) => onMovFormChange({ cuenta: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm">
                                {cuentasDisponibles.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </label>

                        {movForm.tipo === 'compra' && (
                            <>
                                <label className="block">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Producto</span>
                                    <input value={movForm.producto} onChange={(e) => onMovFormChange({ producto: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                                </label>
                                <label className="block">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Categoría</span>
                                    <select value={movForm.categoria} onChange={(e) => onMovFormChange({ categoria: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm">
                                        {categoriasDisponibles.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </label>
                            </>
                        )}

                        <div className={movForm.tipo === 'compra' ? 'grid grid-cols-3 gap-3' : 'grid grid-cols-2 gap-3'}>
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">{movForm.tipo === 'gasolina' ? 'Litros' : 'Cantidad'}</span>
                                <input type="number" step="0.001" min="0" value={movForm.cantidad} onChange={(e) => onMovFormChange({ cantidad: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                            </label>
                            {movForm.tipo === 'compra' && (
                                <label className="block">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Unidad</span>
                                    <select value={movForm.unidad} onChange={(e) => onMovFormChange({ unidad: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm">
                                        {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                                    </select>
                                </label>
                            )}
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Precio unitario</span>
                                <input type="text" inputMode="decimal" value={movForm.precio_unit} onChange={(e) => onMovFormChange({ precio_unit: limpiarMonto(e.target.value) })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                            </label>
                        </div>

                        {movForm.tipo === 'gasolina' && (
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Kilometraje (opcional)</span>
                                <input type="number" min="0" value={movForm.km} onChange={(e) => onMovFormChange({ km: e.target.value })} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                            </label>
                        )}

                        <label className="block">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Total</span>
                            <input type="text" inputMode="decimal" value={movForm.total} onChange={(e) => setMovForm((p) => ({ ...p, total: limpiarMonto(e.target.value) }))} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm font-bold" />
                        </label>

                        <button onClick={guardarMovimiento} disabled={savingMov} className="w-full bg-[#14664a] text-white py-3 rounded-xl font-black text-xs uppercase tracking-widest disabled:opacity-50">
                            {savingMov ? 'Guardando...' : movForm.tipo === 'gasolina' ? 'Guardar carga' : 'Guardar compra'}
                        </button>
                    </div>

                    <div className="space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Últimos movimientos de esta quincena</p>
                        {movsQ.length === 0 && <p className="text-xs text-[#5d6b63]/70">Sin movimientos todavía.</p>}
                        {movsQ.slice(0, 20).map((m) => (
                            <div key={m.id} className="bg-white border-2 border-[#f4f6f3] rounded-xl p-3 flex items-center justify-between">
                                <div>
                                    <p className="text-sm font-bold text-[#17231d]">{m.producto}</p>
                                    <p className="text-[10px] text-[#5d6b63]/80 font-medium">{m.fecha} · {m.tienda || 'Sin tienda'} · {m.categoria}{m.cuenta ? ` · ${m.cuenta}` : ''}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-sm text-[#17231d]">{money(m.total)}</span>
                                    <button onClick={() => borrarMovimiento(m.id)} aria-label="Borrar" className="text-[#5d6b63]/60 hover:text-red-500"><Trash2 size={16} /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {tab === 'fijos' && (
                <div className="space-y-4">
                    <div className="space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Pagos de la quincena</p>
                        {fijosQ.length === 0 && <p className="text-xs text-[#5d6b63]/70">No hay gastos fijos en esta quincena.</p>}
                        {fijosQ.map((f) => (
                            <div key={f.id} className="bg-white border-2 border-[#f4f6f3] rounded-xl p-3 flex items-center justify-between gap-2">
                                <div>
                                    <p className="text-sm font-bold text-[#17231d]">{f.nombre}</p>
                                    <p className="text-[10px] text-[#5d6b63]/80 font-medium">Día {f.dia} · {money(f.pago?.monto ?? f.monto)}</p>
                                </div>
                                <label className="flex items-center gap-2 text-xs font-bold text-[#17231d]">
                                    <input type="checkbox" checked={!!f.pago} onChange={(e) => marcarPago(f, f.pago?.monto ?? f.monto, e.target.checked)} />
                                    Pagado
                                </label>
                            </div>
                        ))}
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">{fijoForm.id ? 'Editar gasto fijo' : 'Agregar gasto fijo'}</p>
                        <label className="block">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Nombre</span>
                            <input value={fijoForm.nombre} onChange={(e) => setFijoForm((p) => ({ ...p, nombre: e.target.value }))} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Día de pago</span>
                                <input type="number" min="1" max="31" value={fijoForm.dia} onChange={(e) => setFijoForm((p) => ({ ...p, dia: e.target.value }))} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                            </label>
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Monto</span>
                                <input type="text" inputMode="decimal" value={fijoForm.monto} onChange={(e) => setFijoForm((p) => ({ ...p, monto: limpiarMonto(e.target.value) }))} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                            </label>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Frecuencia</span>
                                <select value={fijoForm.cada} onChange={(e) => setFijoForm((p) => ({ ...p, cada: e.target.value }))} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm">
                                    <option value="1">Mensual</option>
                                    <option value="2">Bimestral</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Primer mes</span>
                                <input type="month" value={fijoForm.mes_inicio} onChange={(e) => setFijoForm((p) => ({ ...p, mes_inicio: e.target.value }))} className="w-full mt-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                            </label>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={guardarFijo} disabled={savingFijo} className="flex-1 bg-[#14664a] text-white py-3 rounded-xl font-black text-xs uppercase tracking-widest disabled:opacity-50">
                                {savingFijo ? 'Guardando...' : 'Guardar gasto fijo'}
                            </button>
                            {fijoForm.id && (
                                <button onClick={() => setFijoForm(emptyFijoForm())} className="px-4 rounded-xl border-2 border-[#f4f6f3] text-xs font-black uppercase tracking-wider text-[#5d6b63]">Cancelar</button>
                            )}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Todos los gastos fijos</p>
                        {fixed.map((f) => (
                            <div key={f.id} className="bg-white border-2 border-[#f4f6f3] rounded-xl p-3 flex items-center justify-between">
                                <div>
                                    <p className="text-sm font-bold text-[#17231d]">{f.nombre}</p>
                                    <p className="text-[10px] text-[#5d6b63]/80 font-medium">día {f.dia} · {f.cada === 2 ? 'bimestral' : 'mensual'} · {money(f.monto)}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button onClick={() => editarFijo(f)} aria-label="Editar" className="text-[#5d6b63]/70 hover:text-[#14664a]"><Pencil size={16} /></button>
                                    <button onClick={() => borrarFijo(f.id)} aria-label="Borrar" className="text-[#5d6b63]/60 hover:text-red-500"><Trash2 size={16} /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {tab === 'historial' && (
                <div className="space-y-3">
                    <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar producto, tienda o categoría" className="w-full bg-white border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm" />
                    <div className="space-y-2">
                        {historial.length === 0 && <p className="text-xs text-[#5d6b63]/70">Sin resultados.</p>}
                        {historial.map((m) => (
                            <div key={m.id} className="bg-white border-2 border-[#f4f6f3] rounded-xl p-3 flex items-center justify-between">
                                <div>
                                    <p className="text-sm font-bold text-[#17231d]">{m.producto}</p>
                                    <p className="text-[10px] text-[#5d6b63]/80 font-medium">{m.fecha} · {m.tienda || 'Sin tienda'} · {m.cantidad} {m.unidad}{m.cuenta ? ` · ${m.cuenta}` : ''}</p>
                                </div>
                                <span className="font-bold text-sm text-[#17231d]">{money(m.total)}</span>
                            </div>
                        ))}
                    </div>
                    <button onClick={descargarCSV} className="w-full flex items-center justify-center gap-2 bg-white border-2 border-[#f4f6f3] py-3 rounded-xl text-xs font-black uppercase tracking-wider text-[#17231d]">
                        <Download size={14} /> Descargar todo (CSV)
                    </button>
                </div>
            )}

            {tab === 'catalogos' && (
                <div className="space-y-4">
                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Tiendas</p>
                        <div className="flex gap-2">
                            <input
                                value={nuevaTienda}
                                onChange={(e) => setNuevaTienda(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && agregarOpcion('tienda', nuevaTienda)}
                                placeholder="Nombre de la tienda"
                                className="flex-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm"
                            />
                            <button onClick={() => agregarOpcion('tienda', nuevaTienda)} disabled={savingCatalogo} aria-label="Agregar tienda" className="bg-[#14664a] text-white p-2.5 rounded-xl disabled:opacity-50">
                                <Plus size={16} />
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {TIENDAS.slice(0, -1).map((t) => (
                                <span key={t} className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#f4f6f3] text-[#5d6b63]">{t}</span>
                            ))}
                            {customOptions.filter((o) => o.tipo === 'tienda').map((o) => (
                                <span key={o.id} className="text-[11px] font-bold pl-2.5 pr-1.5 py-1 rounded-full bg-[#14664a]/10 text-[#14664a] flex items-center gap-1">
                                    {o.nombre}
                                    <button onClick={() => borrarOpcion(o.id)} aria-label="Quitar tienda" className="hover:text-red-500"><Trash2 size={12} /></button>
                                </span>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Categorías</p>
                        <div className="flex gap-2">
                            <input
                                value={nuevaCategoria}
                                onChange={(e) => setNuevaCategoria(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && agregarOpcion('categoria', nuevaCategoria)}
                                placeholder="Nombre de la categoría"
                                className="flex-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm"
                            />
                            <button onClick={() => agregarOpcion('categoria', nuevaCategoria)} disabled={savingCatalogo} aria-label="Agregar categoría" className="bg-[#14664a] text-white p-2.5 rounded-xl disabled:opacity-50">
                                <Plus size={16} />
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {CATS.slice(0, -1).map((c) => (
                                <span key={c} className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#f4f6f3] text-[#5d6b63]">{c}</span>
                            ))}
                            {customOptions.filter((o) => o.tipo === 'categoria').map((o) => (
                                <span key={o.id} className="text-[11px] font-bold pl-2.5 pr-1.5 py-1 rounded-full bg-[#14664a]/10 text-[#14664a] flex items-center gap-1">
                                    {o.nombre}
                                    <button onClick={() => borrarOpcion(o.id)} aria-label="Quitar categoría" className="hover:text-red-500"><Trash2 size={12} /></button>
                                </span>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white border-2 border-[#f4f6f3] rounded-[1.5rem] p-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b63]">Cuentas (efectivo, débito, crédito, bancos...)</p>
                        <div className="flex gap-2">
                            <input
                                value={nuevaCuenta}
                                onChange={(e) => setNuevaCuenta(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && agregarOpcion('cuenta', nuevaCuenta)}
                                placeholder="Ej. BBVA débito, Nu crédito..."
                                className="flex-1 bg-[#f4f6f3]/50 border-2 border-[#f4f6f3] rounded-xl px-3 py-2 text-sm"
                            />
                            <button onClick={() => agregarOpcion('cuenta', nuevaCuenta)} disabled={savingCatalogo} aria-label="Agregar cuenta" className="bg-[#14664a] text-white p-2.5 rounded-xl disabled:opacity-50">
                                <Plus size={16} />
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {CUENTAS.slice(0, -1).map((c) => (
                                <span key={c} className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#f4f6f3] text-[#5d6b63]">{c}</span>
                            ))}
                            {customOptions.filter((o) => o.tipo === 'cuenta').map((o) => (
                                <span key={o.id} className="text-[11px] font-bold pl-2.5 pr-1.5 py-1 rounded-full bg-[#14664a]/10 text-[#14664a] flex items-center gap-1">
                                    {o.nombre}
                                    <button onClick={() => borrarOpcion(o.id)} aria-label="Quitar cuenta" className="hover:text-red-500"><Trash2 size={12} /></button>
                                </span>
                            ))}
                        </div>
                    </div>

                    <p className="text-[11px] text-[#5d6b63]/70 leading-relaxed px-1">
                        Las que aparecen en gris son las de siempre y no se pueden quitar. Las que agregues aquí aparecerán también en las listas de tienda, categoría y cuenta al registrar movimientos.
                    </p>
                </div>
            )}
        </div>
    );
};
