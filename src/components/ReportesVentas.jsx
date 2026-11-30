import React, { useState, useEffect, useCallback } from "react";
import {
  ShoppingCart, DollarSign, TrendingUp, Users,
  ChevronLeft, Package, Award,
  ReceiptText, Layers, ArrowUp, ArrowDown,
  BarChart2, Percent, CircleDollarSign
} from "lucide-react";
import { authFetchJson } from "../utils/authFetch";
import "../styles/ReportesVentas.css";

// Todo /api/ventas-reports exige token. Las llamadas pasan por authFetchJson
// (el mismo cliente que usan monthly-reports), no por fetch a mano: así el día
// que cambie la forma de guardar el token, no hay que acordarse de este archivo.
const API_URL = import.meta.env.VITE_API_URL + "/api/ventas-reports";
const MESES       = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const MESES_SHORT = ["","Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
const DIAS_SHORT  = ["Do","Lu","Ma","Mi","Ju","Vi","Sa"];
const COLORS      = ["#b45309","#047857","#b91c1c","#4338ca","#1d4ed8","#b45309","#be185d"];

// Punto como separador de miles (estándar de Costa Rica): ₡1.234.567
const milesPunto = (n) => Math.round(n || 0).toLocaleString("es-CR").replace(/\s/g, ".");
const fmt    = (n) => String.fromCodePoint(0x20a1) + milesPunto(n);
const fmtN   = (n) => milesPunto(n);
const pct    = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
const fmtPct = (n) => `${(n || 0).toFixed(1)}%`;
const clamp  = (v, mn, mx) => Math.min(mx, Math.max(mn, v));

function getDiagnostico(margen, productosConMargenBajo = 0) {
  let emoji, texto, color;
  if (margen < 20)      { emoji = "\u{1F534}"; texto = "Margen muy bajo \u00b7 Revisar precios urgente"; color = "#b91c1c"; }
  else if (margen < 35) { emoji = "\u{1F7E1}"; texto = "Margen ajustado \u00b7 Hay espacio para mejorar"; color = "#b45309"; }
  else if (margen < 50) { emoji = "\u{1F7E2}"; texto = "Margen saludable \u00b7 Buen desempe\u00f1o"; color = "#047857"; }
  else if (margen < 70) { emoji = "\u{1F7E2}"; texto = "Margen muy bueno \u00b7 Sigue as\u00ed"; color = "#047857"; }
  else                  { emoji = "\u2705";     texto = "Margen excelente"; color = "#047857"; }
  if (productosConMargenBajo > 0) texto += " \u00b7 " + productosConMargenBajo + " producto" + (productosConMargenBajo > 1 ? "s" : "") + " bajo 20%";
  return { emoji, texto, color };
}

function KPICard({ label, value, sub, icon: Icon, color = "#b45309", trend, diagnostico }) {
  return (
    <div className="rv-kpi-card">
      <div className="rv-kpi-accent" style={{ background: color }} />
      {Icon && <div className="rv-kpi-icon"><Icon size={26} color={color} /></div>}
      <div className="rv-kpi-label">{label}</div>
      <div className="rv-kpi-value">{value}</div>
      {sub && <div className="rv-kpi-sub">{sub}</div>}
      {diagnostico && <div className="rv-kpi-diagnostico" style={{ color: diagnostico.color }}><span>{diagnostico.emoji}</span><span>{diagnostico.texto}</span></div>}
      {trend !== undefined && (
        <div className="rv-kpi-trend">
          {trend >= 0 ? <ArrowUp size={11} color="#047857" /> : <ArrowDown size={11} color="#b91c1c" />}
          <span style={{ color: trend >= 0 ? "#047857" : "#b91c1c" }}>{Math.abs(trend)}%</span>
          <span className="rv-kpi-trend-label">vs mes ant.</span>
        </div>
      )}
    </div>
  );
}

function BarRow({ label, value, maxValue, color, right }) {
  return (
    <div className="rv-bar-row">
      <span className="rv-bar-label" title={label}>{label}</span>
      <div className="rv-bar-track"><div className="rv-bar-fill" style={{ width: `${pct(value, maxValue)}%`, background: color }} /></div>
      {right && <span className="rv-bar-right">{right}</span>}
      <span className="rv-bar-val">{fmt(value)}</span>
    </div>
  );
}

function GananciaChip({ ganancia, margen }) {
  const color = ganancia > 0 ? "#047857" : ganancia < 0 ? "#b91c1c" : "#6b7280";
  return (
    <span className="rv-ganancia-chip" style={{ color, borderColor: `${color}40`, background: `${color}12` }}>
      {ganancia >= 0 ? "+" : ""}{fmt(ganancia)}
      {margen !== undefined && <span className="rv-ganancia-chip-pct"> {fmtPct(margen)}</span>}
    </span>
  );
}

function RankingProductos({ productos = [] }) {
  const medallas = ["🥇", "🥈", "🥉"];
  const max = productos[0]?.totalVendido || 1;
  if (!productos.length) return <div className="rv-empty">Sin productos registrados este período</div>;
  return (
    <div className="rv-ranking-lista">
      {productos.map((p, i) => {
        const margenProd = p.totalRecaudado > 0 ? ((p.ganancia || 0) / p.totalRecaudado) * 100 : 0;
        return (
          <div key={p.nombre + i} className="rv-ranking-row">
            <span className="rv-ranking-pos">{i < 3 ? medallas[i] : <span className="rv-ranking-num">{i + 1}</span>}</span>
            <span className="rv-ranking-nombre" title={p.nombre}>{p.nombre}</span>
            <div className="rv-ranking-right">
              <div className="rv-bar-track" style={{ width: 50 }}><div className="rv-bar-fill" style={{ width: `${pct(p.totalVendido, max)}%`, background: COLORS[i % COLORS.length] }} /></div>
              <span className="rv-ranking-uds">{fmtN(p.totalVendido)}u</span>
              <span className="rv-ranking-rec">{fmt(p.totalRecaudado)}</span>
              <GananciaChip ganancia={p.ganancia || 0} margen={margenProd} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Badge de margen con color según salud
function margenBadge(mg) {
  const color = mg > 20 ? "#047857" : mg > 0 ? "#b45309" : "#b91c1c";
  return (
    <span className="rv-margen-badge" style={{ background: `${color}1f`, color }}>{fmtPct(mg)}</span>
  );
}

// Tabla con el detalle de TODOS los productos vendidos en el mes
function TablaProductosDetalle({ productos = [] }) {
  if (!productos.length) return <div className="rv-empty">Sin productos vendidos este mes</div>;
  const rows = [...productos].sort((a, b) => (b.totalRecaudado || 0) - (a.totalRecaudado || 0));
  const tUds   = rows.reduce((s, p) => s + (p.totalVendido || 0), 0);
  const tRec   = rows.reduce((s, p) => s + (p.totalRecaudado || 0), 0);
  const tGan   = rows.reduce((s, p) => s + (p.ganancia || 0), 0);
  const tCosto = tRec - tGan;
  const tMargen = tRec > 0 ? (tGan / tRec) * 100 : 0;
  return (
    <div className="rv-card">
      <div className="rv-prod-head">
        <span className="rv-c-nom">Producto</span>
        <span className="rv-col-uds rv-prod-num rv-c-ven">Uds</span>
        <span className="rv-col-rec rv-prod-num rv-c-rec">Recaudado</span>
        <span className="rv-col-costo rv-prod-num rv-c-cos">Costo</span>
        <span className="rv-prod-num rv-c-gan">Ganancia</span>
        <span className="rv-prod-right rv-c-mg">Margen</span>
      </div>
      {rows.map((p, i) => {
        const costo = (p.totalRecaudado || 0) - (p.ganancia || 0);
        const mg = p.totalRecaudado > 0 ? ((p.ganancia || 0) / p.totalRecaudado) * 100 : 0;
        return (
          <div key={p.nombre + i} className="rv-prod-row">
            <span className="rv-prod-nombre rv-c-nom" title={p.nombre}>{p.nombre}</span>
            <span className="rv-linea2">
              <span className="rv-col-uds rv-prod-num rv-c-ven">{fmtN(p.totalVendido)}u</span>
              <span className="rv-col-rec rv-prod-num rv-c-rec" data-lbl="Recaudado" style={{ color: "#b45309" }}>{fmt(p.totalRecaudado)}</span>
              <span className="rv-col-costo rv-prod-num rv-c-cos" data-lbl="Costo" style={{ color: "#b91c1c" }}>{fmt(costo)}</span>
            </span>
            <span className="rv-prod-num rv-c-gan" style={{ color: "#047857", fontWeight: 600 }}>{fmt(p.ganancia || 0)}</span>
            <span className="rv-prod-right rv-c-mg">{margenBadge(mg)}</span>
          </div>
        );
      })}
      <div className="rv-prod-total">
        <span className="rv-c-nom">Total ({fmtN(rows.length)})</span>
        <span className="rv-linea2">
          <span className="rv-col-uds rv-prod-num rv-c-ven">{fmtN(tUds)}u</span>
          <span className="rv-col-rec rv-prod-num rv-c-rec" data-lbl="Recaudado" style={{ color: "#b45309" }}>{fmt(tRec)}</span>
          <span className="rv-col-costo rv-prod-num rv-c-cos" data-lbl="Costo" style={{ color: "#b91c1c" }}>{fmt(tCosto)}</span>
        </span>
        <span className="rv-prod-num rv-c-gan" style={{ color: "#047857" }}>{fmt(tGan)}</span>
        <span className="rv-prod-right rv-c-mg">{margenBadge(tMargen)}</span>
      </div>
    </div>
  );
}

function CalendarioHeatmap({ dias = [], año, mes }) {
  const [tooltip, setTooltip] = useState(null);
  const primerDia = new Date(año, mes - 1, 1).getDay();
  const diasEnMes = new Date(año, mes, 0).getDate();
  const maxRec    = Math.max(...dias.map((d) => d.totalRecaudado || 0), 1);
  const celdas = [
    ...Array(primerDia).fill(null),
    ...Array.from({ length: diasEnMes }, (_, i) => {
      const info = dias.find((x) => x.dia === i + 1);
      return { dia: i + 1, rec: info?.totalRecaudado || 0, ventas: info?.totalVentas || 0, gan: info?.ganancia || 0 };
    }),
  ];
  return (
    <div className="rv-cal-wrapper">
      <div className="rv-cal-grid">
        {DIAS_SHORT.map((d) => <div key={d} className="rv-cal-hdr">{d}</div>)}
        {celdas.map((c, i) => {
          if (!c) return <div key={`e-${i}`} />;
          const alpha = c.rec > 0 ? clamp((c.rec / maxRec) * 0.8 + 0.12, 0.12, 0.92) : 0;
          const isHot = tooltip?.dia === c.dia;
          return (
            <div key={c.dia} className="rv-cal-cell"
              style={{ background: c.rec > 0 ? `rgba(30,58,138,${alpha})` : "#f1f5f9", color: alpha > 0.5 ? "#fff" : "#94a3b8", outline: isHot ? "2px solid #1e3a8a" : "none" }}
              onMouseEnter={() => setTooltip(c)} onMouseLeave={() => setTooltip(null)}>
              {c.dia}
              {isHot && (
                <div className="rv-cal-tooltip">
                  <strong>Día {c.dia}</strong>
                  <span>{fmt(c.rec)}</span>
                  <span style={{ color: "#047857" }}>Gan: {fmt(c.gan)}</span>
                  <span className="rv-cal-tooltip-sub">{c.ventas} venta{c.ventas !== 1 ? "s" : ""}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="rv-cal-legend">
        <span>Menos</span>
        {[0.12, 0.3, 0.5, 0.7, 0.9].map((o) => <div key={o} className="rv-cal-legend-dot" style={{ background: `rgba(30,58,138,${o})` }} />)}
        <span>Más</span>
      </div>
    </div>
  );
}

// ─── Ventas por mes (vista del año) ─────────────────────────────────────────
// Gráfico de línea, solo montos: lo recaudado (azul, con área suave) y la
// ganancia (verde), en la misma escala de colones. Tocar un mes lo marca con
// una línea vertical y abajo sale su detalle en plata, contra el mes anterior,
// con el botón para abrirlo. Arranca en el mes más reciente. El tramo hacia el
// mes en curso va punteado: ese mes todavía no terminó.
// Reemplazó a las barras apiladas costo/ganancia, que no decían cuánto era
// cada mes y en el teléfono abrían el mes con el primer toque.
const MESES_MINUS = MESES.map((m) => m.toLowerCase());
const COLOR_VENDIDO = "#1d4ed8";
const COLOR_GANANCIA = "#047857";
const enMiles = (n) => (n >= 1000 ? `${String.fromCodePoint(0x20a1)}${milesPunto(n / 1000)} mil` : fmt(n));

// Escala "redonda" para las líneas guía: 50 mil, 100 mil, 200 mil…
const pasoRedondo = (max) => {
  const crudo = max / 3;
  const pot = 10 ** Math.floor(Math.log10(crudo || 1));
  return [1, 2, 2.5, 5, 10].map((k) => k * pot).find((v) => v >= crudo) || pot * 10;
};

// Ancho real del contenedor: el SVG se dibuja a ese tamaño (sin estirar
// letras) y se rehace si cambia, por ejemplo al girar el teléfono.
function useAncho() {
  const [ancho, setAncho] = useState(0);
  const [nodo, setNodo] = useState(null);
  // Se mide al montar (callback ref), así el primer dibujo ya tiene ancho y
  // no depende de cuándo avise el ResizeObserver.
  const ref = useCallback((n) => {
    if (n) setAncho(Math.round(n.getBoundingClientRect().width));
    setNodo(n);
  }, []);
  useEffect(() => {
    if (!nodo) return undefined;
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    ro.observe(nodo);
    return () => ro.disconnect();
  }, [nodo]);
  return [ref, ancho];
}

function GraficoMeses({ meses = [], año, onSelectMes }) {
  const [ref, ancho] = useAncho();
  const hoy = new Date();
  const esAñoActual = Number(año) === hoy.getFullYear();
  const mesHoy = hoy.getMonth() + 1;
  const filas = meses.map((m) => ({
    mes: m.mes,
    rec: m.totalRecaudado || 0,
    gan: m.gananciaTotal || 0,
    costo: m.totalCosto ?? ((m.totalRecaudado || 0) - (m.gananciaTotal || 0)),
    hay: (m.totalRecaudado || 0) > 0,
    enCurso: esAñoActual && m.mes === mesHoy,
  }));
  const conVentas = filas.filter((m) => m.hay);
  const cerrados = conVentas.filter((m) => !m.enCurso);
  const promedio = cerrados.length ? cerrados.reduce((a, m) => a + m.rec, 0) / cerrados.length : 0;
  const mejor = cerrados.reduce((b, m) => (!b || m.rec > b.rec ? m : b), null);
  const [elegido, setElegido] = useState(() => conVentas[conVentas.length - 1]?.mes ?? null);

  if (!conVentas.length) return <div className="rv-empty">Sin ventas este año</div>;

  const sel = conVentas.find((m) => m.mes === elegido) || null;
  const previo = sel ? [...conVentas].reverse().find((m) => m.mes < sel.mes) : null;
  const dif = sel && previo && !sel.enCurso ? sel.rec - previo.rec : null;
  const difPct = dif != null && previo.rec > 0 ? (dif / previo.rec) * 100 : null;
  const diasMes = sel ? new Date(año, sel.mes, 0).getDate() : 0;

  // Geometría
  const ALTO = 190, IZQ = 56, DER = 12, ARR = 16, ABA = 26;
  const W = Math.max(ancho, 260);
  const maxRec = Math.max(...filas.map((m) => m.rec), 1);
  const paso = pasoRedondo(maxRec);
  const tope = paso * Math.ceil(maxRec / paso);
  const x = (mes) => IZQ + ((mes - 1) / 11) * (W - IZQ - DER);
  const y = (v) => ARR + (1 - v / tope) * (ALTO - ARR - ABA);
  const guias = Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso);

  // Tramos: sólido entre meses cerrados, punteado hacia el mes en curso.
  const camino = (clave) => {
    const pts = conVentas.map((m) => [x(m.mes), y(m[clave])]);
    const curso = conVentas[conVentas.length - 1]?.enCurso;
    const solidos = curso ? pts.slice(0, -1) : pts;
    const d = solidos.map(([a, b], i) => `${i ? "L" : "M"}${a},${b}`).join(" ");
    const n = pts.length;
    const dCurso = curso && n > 1 ? `M${pts[n - 2][0]},${pts[n - 2][1]} L${pts[n - 1][0]},${pts[n - 1][1]}` : "";
    return { d, dCurso, solidos };
  };
  const vend = camino("rec");
  const gan = camino("gan");
  const ult = vend.solidos[vend.solidos.length - 1];
  const area = vend.solidos.length > 1
    ? `${vend.d} L${ult[0]},${y(0)} L${vend.solidos[0][0]},${y(0)} Z`
    : "";
  const columna = (W - IZQ - DER) / 11;

  return (
    <div className="rv-gm">
      {mejor && (
        <p className="rv-gm-resumen">
          El mejor mes fue <strong>{MESES[mejor.mes]}</strong>: se recaudaron <strong>{fmt(mejor.rec)}</strong>.
          {" "}En promedio se recaudan <strong>{fmt(promedio)}</strong> por mes.
        </p>
      )}
      <div className="rv-gm-leyenda">
        <span><i style={{ background: COLOR_VENDIDO }} />Recaudado</span>
        <span><i style={{ background: COLOR_GANANCIA }} />Ganancia</span>
        <span className="rv-gm-leyenda-hint">Tocá un mes para ver el detalle</span>
      </div>

      <div ref={ref} className="rv-gm-lienzo">
        {ancho > 0 && (
          <svg width={W} height={ALTO} role="img" aria-label="Recaudado y ganancia por mes">
            {guias.map((v) => (
              <g key={v}>
                <line x1={IZQ} x2={W - DER} y1={y(v)} y2={y(v)} className="rv-gm-guia" />
                <text x={IZQ - 8} y={y(v) + 4} textAnchor="end" className="rv-gm-eje">{v === 0 ? fmt(0) : enMiles(v)}</text>
              </g>
            ))}
            {filas.map((m) => (
              <text key={m.mes} x={x(m.mes)} y={ALTO - 8} textAnchor="middle"
                className={`rv-gm-eje${m.mes === elegido ? " rv-gm-eje--sel" : ""}${m.hay ? "" : " rv-gm-eje--vacio"}`}>
                {MESES_SHORT[m.mes]}
              </text>
            ))}
            {sel && <line x1={x(sel.mes)} x2={x(sel.mes)} y1={ARR - 4} y2={y(0)} className="rv-gm-cruz" />}

            {area && <path d={area} fill={COLOR_VENDIDO} opacity="0.08" />}
            <path d={vend.d} fill="none" stroke={COLOR_VENDIDO} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {vend.dCurso && <path d={vend.dCurso} fill="none" stroke={COLOR_VENDIDO} strokeWidth="2" strokeDasharray="4 4" />}
            <path d={gan.d} fill="none" stroke={COLOR_GANANCIA} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {gan.dCurso && <path d={gan.dCurso} fill="none" stroke={COLOR_GANANCIA} strokeWidth="2" strokeDasharray="4 4" />}

            {conVentas.map((m) => {
              const s = m.mes === elegido;
              const r = s ? 5.5 : 4;
              return (
                <g key={m.mes}>
                  <circle cx={x(m.mes)} cy={y(m.rec)} r={r} fill={m.enCurso ? "#fff" : COLOR_VENDIDO} stroke={m.enCurso ? COLOR_VENDIDO : "#fff"} strokeWidth="2" />
                  <circle cx={x(m.mes)} cy={y(m.gan)} r={r} fill={m.enCurso ? "#fff" : COLOR_GANANCIA} stroke={m.enCurso ? COLOR_GANANCIA : "#fff"} strokeWidth="2" />
                </g>
              );
            })}

            {/* Zonas táctiles: toda la columna de cada mes */}
            {filas.map((m) => (
              <rect key={m.mes} x={x(m.mes) - columna / 2} y={0} width={columna} height={ALTO}
                fill="transparent" style={{ cursor: m.hay ? "pointer" : "default" }}
                onClick={() => m.hay && setElegido(m.mes)}>
                <title>{m.hay ? `${MESES[m.mes]}: ${fmt(m.rec)} recaudados` : `${MESES[m.mes]}: sin ventas`}</title>
              </rect>
            ))}
          </svg>
        )}
      </div>

      {sel && (
        <div className="rv-gm-detalle">
          <p className="rv-gm-detalle-mes">
            {MESES[sel.mes]} {año}
            {sel.enCurso && <span className="rv-gm-curso"> · va en curso (día {hoy.getDate()} de {diasMes})</span>}
          </p>
          {/* La resta a la vista: de dónde sale la ganancia. El costo es la
              distancia entre la línea azul y la verde. */}
          <div className="rv-gm-resta">
            <div className="rv-gm-resta-fila">
              <span className="rv-gm-cifra-lbl"><i style={{ background: COLOR_VENDIDO }} />Recaudado</span>
              <span className="rv-gm-resta-monto">{fmt(sel.rec)}</span>
            </div>
            <div className="rv-gm-resta-fila rv-gm-resta-fila--costo">
              <span className="rv-gm-cifra-lbl">− Costo de los productos</span>
              <span className="rv-gm-resta-monto">{fmt(sel.costo)}</span>
            </div>
            <div className="rv-gm-resta-fila rv-gm-resta-fila--total">
              <span className="rv-gm-cifra-lbl"><i style={{ background: COLOR_GANANCIA }} />= Ganancia</span>
              <span className="rv-gm-resta-monto" style={{ color: COLOR_GANANCIA }}>{fmt(sel.gan)}</span>
            </div>
          </div>
          {dif != null && (
            <p className={`rv-gm-contra ${dif >= 0 ? "rv-gm-sube" : "rv-gm-baja"}`}>
              {dif >= 0 ? "▲" : "▼"} Se recaudaron {fmt(Math.abs(dif))} {dif >= 0 ? "más" : "menos"} que en {MESES_MINUS[previo.mes]}
              {difPct != null && ` (${dif >= 0 ? "+" : "−"}${fmtPct(Math.abs(difPct))})`}
            </p>
          )}
          {sel.enCurso && previo && (
            <p className="rv-gm-contra rv-gm-neutro">
              {MESES[previo.mes]} cerró con {fmt(previo.rec)} recaudados.
            </p>
          )}
          <button type="button" className="rv-gm-abrir" onClick={() => onSelectMes(sel.mes)}>
            Ver {MESES_MINUS[sel.mes]} completo →
          </button>
        </div>
      )}
    </div>
  );
}

function VistaAnual({ data, onSelectMes }) {
  const meses    = data?.meses || [];
  const totRec   = meses.reduce((a, m) => a + (m.totalRecaudado || 0), 0);
  const totVen   = meses.reduce((a, m) => a + (m.totalVentas    || 0), 0);
  const totUds   = meses.reduce((a, m) => a + (m.totalUnidadesVendidas || 0), 0);
  const totCosto = meses.reduce((a, m) => a + (m.totalCosto     || 0), 0);
  const totGan   = meses.reduce((a, m) => a + (m.gananciaTotal  || 0), 0);
  const ticket   = totVen > 0 ? totRec / totVen : 0;
  const margenAno = totRec > 0 ? (totGan / totRec) * 100 : 0;
  return (
    <>
      <div className="rv-kpis">
        <KPICard label="Total recaudado"   value={fmt(totRec)}   sub={`Año ${data?.año}`}            icon={DollarSign}       color="#b45309" />
        <KPICard label="Ganancia total"    value={fmt(totGan)}   sub={fmtPct(margenAno)+" margen"}   icon={TrendingUp}       color="#047857" />
        <KPICard label="Costo productos"   value={fmt(totCosto)} sub="Total invertido"               icon={CircleDollarSign} color="#b91c1c" />
        <KPICard label="Total ventas"      value={fmtN(totVen)}  sub="Transacciones"                 icon={ShoppingCart}     color="#4338ca" />
        <KPICard label="Ticket promedio"   value={fmt(ticket)}   sub="Por transacción"               icon={ReceiptText}      color="#1d4ed8" />
        <KPICard label="Unidades vendidas" value={fmtN(totUds)}  sub="Productos despachados"         icon={Package}          color="#b45309" />
      </div>
      <div className="rv-seccion">
        <p className="rv-seccion-titulo"><BarChart2 size={12} style={{ display:"inline", marginRight:6, verticalAlign:"middle" }} />Ventas por mes</p>
        <div className="rv-card">
          <GraficoMeses meses={meses} año={data?.año} onSelectMes={onSelectMes} />
        </div>
      </div>
      <div className="rv-seccion">
        <p className="rv-seccion-titulo"><Layers size={12} style={{ display:"inline", marginRight:6, verticalAlign:"middle" }} />Detalle por mes</p>
        <div className="rv-card">
          <div className="rv-tabla-anual-head rv-tabla-6col"><span className="rv-c-nom">Mes</span><span className="rv-c-ven">Ventas</span><span className="rv-c-rec">Recaudado</span><span className="rv-c-cos">Costo</span><span className="rv-c-gan">Ganancia</span><span className="rv-c-mg" style={{ textAlign:"right" }}>Margen</span></div>
          <div className="rv-tabla-anual-divider" />
          {meses.map((m) => {
            const mg = m.totalRecaudado > 0 ? ((m.gananciaTotal||0)/m.totalRecaudado)*100 : 0;
            return (
              <div key={m.mes} className={`rv-tabla-anual-row rv-tabla-6col${m.totalVentas?" rv-tabla-anual-row--activo":""}`} onClick={() => m.totalVentas && onSelectMes(m.mes)}>
                <span className="rv-tabla-mes-nombre rv-c-nom">{m.nombreMes || MESES[m.mes]}</span>
                <span className="rv-linea2">
                  <span className="rv-tabla-cell rv-c-ven" data-suf=" ventas">{fmtN(m.totalVentas)}</span>
                  <span className="rv-tabla-cell rv-tabla-cell--accent rv-c-rec" data-lbl="Recaudado">{fmt(m.totalRecaudado)}</span>
                  <span className="rv-tabla-cell rv-c-cos" data-lbl="Costo" style={{ color:"#b91c1c" }}>{fmt(m.totalCosto)}</span>
                </span>
                <span className="rv-tabla-cell rv-c-gan" style={{ color:"#047857", fontWeight:600 }}>{fmt(m.gananciaTotal)}</span>
                <span className="rv-tabla-cell rv-tabla-cell--right rv-c-mg">
                  <span className="rv-margen-badge" style={{ background:mg>20?"rgba(4,120,87,0.12)":mg>0?"rgba(180,83,9,0.12)":"rgba(185,28,28,0.12)", color:mg>20?"#047857":mg>0?"#b45309":"#b91c1c" }}>{fmtPct(mg)}</span>
                </span>
              </div>
            );
          })}
          <div className="rv-tabla-anual-divider" />
          <div className="rv-tabla-anual-total rv-tabla-6col">
            <span className="rv-c-nom">Total año</span><span className="rv-linea2">
              <span className="rv-c-ven" data-suf=" ventas">{fmtN(totVen)}</span>
              <span className="rv-c-rec" data-lbl="Recaudado" style={{ color:"#b45309" }}>{fmt(totRec)}</span>
              <span className="rv-c-cos" data-lbl="Costo" style={{ color:"#b91c1c" }}>{fmt(totCosto)}</span>
            </span>
            <span className="rv-c-gan" style={{ color:"#047857" }}>{fmt(totGan)}</span>
            <span className="rv-c-mg" style={{ textAlign:"right" }}>
              <span className="rv-margen-badge" style={{ background:margenAno>20?"rgba(4,120,87,0.15)":"rgba(180,83,9,0.15)", color:margenAno>20?"#047857":"#b45309" }}>{fmtPct(margenAno)}</span>
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

function VistaMensual({ reporte: r }) {
  if (!r) return null;
  const empleados = [...(r.porEmpleado||[])].sort((a,b)=>b.totalRecaudado-a.totalRecaudado);
  const productos = [...(r.productosMasVendidos||[])].slice(0,10);
  const maxEmp    = Math.max(...empleados.map((e)=>e.totalRecaudado||0),1);
  const totRec    = r.totalRecaudado||0;
  const ganancia  = r.gananciaTotal||0;
  const costo     = r.totalCosto||0;
  const margen    = r.margenPromedio||0;
  const productosConMargenBajo = productos.filter((p)=>{ const m=p.totalRecaudado>0?((p.ganancia||0)/p.totalRecaudado)*100:0; return m<20&&p.totalRecaudado>0; }).length;
  const diagnostico = getDiagnostico(margen, productosConMargenBajo);
  return (
    <>
      <div className="rv-kpis">
        <KPICard label="Total recaudado"   value={fmt(totRec)}                   sub={`${r.nombreMes} ${r.año}`}   icon={DollarSign}       color="#b45309" />
        <KPICard label="Ganancia neta"     value={fmt(ganancia)}                 sub={`Margen ${fmtPct(margen)}`}  icon={TrendingUp}       color="#047857" diagnostico={diagnostico} />
        <KPICard label="Costo productos"   value={fmt(costo)}                    sub="Total invertido"             icon={CircleDollarSign} color="#b91c1c" />
        <KPICard label="Total ventas"      value={fmtN(r.totalVentas)}           sub="Transacciones"               icon={ShoppingCart}     color="#4338ca" />
        <KPICard label="Ticket promedio"   value={fmt(r.ticketPromedio)}         sub="Por transacción"             icon={ReceiptText}      color="#1d4ed8" />
        <KPICard label="Unidades vendidas" value={fmtN(r.totalUnidadesVendidas)} sub="Productos despachados"       icon={Package}          color="#b45309" />
      </div>
      <div className="rv-seccion">
        <p className="rv-seccion-titulo"><Percent size={12} style={{ display:"inline", marginRight:6, verticalAlign:"middle" }} />Desglose financiero del mes</p>
        <div className="rv-card rv-desglose-card">
          <div className="rv-desglose-barra-wrap"><div className="rv-desglose-barra"><div className="rv-desglose-seg" style={{ width:`${pct(costo,totRec)}%`, background:"#b91c1c", opacity:0.7 }} /><div className="rv-desglose-seg" style={{ width:`${pct(ganancia,totRec)}%`, background:"#047857" }} /></div></div>
          <div className="rv-desglose-items">
            <div className="rv-desglose-item"><span className="rv-desglose-dot" style={{ background:"#b45309" }} /><span className="rv-desglose-lbl">Recaudado</span><span className="rv-desglose-val" style={{ color:"#b45309" }}>{fmt(totRec)}</span><span className="rv-desglose-pct">100%</span></div>
            <div className="rv-desglose-item"><span className="rv-desglose-dot" style={{ background:"#b91c1c" }} /><span className="rv-desglose-lbl">Costo</span><span className="rv-desglose-val" style={{ color:"#b91c1c" }}>{fmt(costo)}</span><span className="rv-desglose-pct">{fmtPct(pct(costo,totRec))}</span></div>
            <div className="rv-desglose-item"><span className="rv-desglose-dot" style={{ background:"#047857" }} /><span className="rv-desglose-lbl">Ganancia</span><span className="rv-desglose-val" style={{ color:"#047857" }}>{fmt(ganancia)}</span><span className="rv-desglose-pct">{fmtPct(margen)}</span></div>
          </div>
        </div>
      </div>
      {/* "Resumen de pagos" se quitó: repetía recaudado, costo, ganancia y
          margen de las tarjetas, y "monto recibido / vuelto" no aporta porque
          la caja anota el monto justo (2 de 1.906 ventas tenían vuelto). */}
      <div className="rv-dos-col">
        <div className="rv-seccion">
          <p className="rv-seccion-titulo"><Users size={12} style={{ display:"inline", marginRight:6, verticalAlign:"middle" }} />Por cajero</p>
          <div className="rv-card">
            {empleados.length===0 && <div className="rv-empty">Sin datos de cajeros</div>}
            {empleados.map((e,i)=>{ const margenEmp=e.totalRecaudado>0?((e.ganancia||0)/e.totalRecaudado)*100:0; return (<div key={e.nombre+i} className="rv-empleado-bloque"><BarRow label={e.nombre} value={e.totalRecaudado||0} maxValue={maxEmp} color={COLORS[i%COLORS.length]} right={`${fmtN(e.totalVentas)} ${e.totalVentas === 1 ? "venta" : "ventas"} · promedio ${fmt(e.ticketPromedio)}`} /><div className="rv-empleado-gan"><GananciaChip ganancia={e.ganancia||0} margen={margenEmp} /></div></div>); })}
          </div>
        </div>
        <div className="rv-seccion">
          <p className="rv-seccion-titulo"><Award size={12} style={{ display:"inline", marginRight:6, verticalAlign:"middle" }} />Productos más vendidos</p>
          <div className="rv-card"><RankingProductos productos={productos} /></div>
        </div>
      </div>
      <div className="rv-seccion">
        <p className="rv-seccion-titulo"><Package size={12} style={{ display:"inline", marginRight:6, verticalAlign:"middle" }} />Detalle de productos — todos ({fmtN((r.productosMasVendidos||[]).length)})</p>
        <TablaProductosDetalle productos={r.productosMasVendidos || []} />
      </div>
      <div className="rv-seccion">
        <p className="rv-seccion-titulo"><ReceiptText size={12} style={{ display:"inline", marginRight:6, verticalAlign:"middle" }} />Actividad diaria — {r.nombreMes} {r.año}</p>
        <div className="rv-card"><CalendarioHeatmap dias={r.porDia} año={r.año} mes={r.mes} /></div>
      </div>
    </>
  );
}

export default function ReportesVentas() {
  const añoActual = new Date().getFullYear();
  const [años,        setAños]        = useState([añoActual]);
  const [selectedAño, setSelectedAño] = useState(añoActual);
  const [selectedMes, setSelectedMes] = useState(0);
  const [data,        setData]        = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState(null);

  useEffect(() => {
    authFetchJson(`${API_URL}/anos-disponibles`)
      .then((d) => { if (d.años?.length) setAños(d.años); })
      .catch(() => {});
  }, []);

  const cargarDatos = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      if (selectedMes === 0) {
        const d = await authFetchJson(`${API_URL}/${selectedAño}`);
        if (!d.ok) throw new Error();
        setData({ tipo:"anual", payload:d });
      } else {
        const d = await authFetchJson(`${API_URL}/${selectedAño}/${selectedMes}`);
        setData({ tipo:"mensual", payload:d.reporte });
      }
    } catch (e) {
      // Sesión vencida o sin permiso: authFetch ya está redirigiendo, así que
      // no pintamos el error sobre una pantalla que está por desaparecer.
      if (e?.esSesion) return;
      setError("No hay datos para este período todavía.");
      setData(null);
    } finally { setLoading(false); }
  }, [selectedAño, selectedMes]);

  useEffect(() => { cargarDatos(); }, [cargarDatos]);

  if (loading && !data) return (
    <div className="rv-loading-screen">
      <div className="rv-loading-spinner" />
      <p className="rv-loading-text">Cargando reportes de ventas…</p>
    </div>
  );

  return (
    <div className="rv-page">
      <div className="rv-header">
        <div className="rv-header-left">
          {selectedMes !== 0 && (
            <button className="rv-btn-back" onClick={() => setSelectedMes(0)}><ChevronLeft size={14} /> Año {selectedAño}</button>
          )}
          <div>
            <div className="rv-header-badge">Ventas</div>
            <h1 className="rv-header-titulo">{selectedMes === 0 ? `Resumen ${selectedAño}` : `${MESES[selectedMes]} ${selectedAño}`}</h1>
          </div>
        </div>

        {/* Controles sin botón Regenerar */}
        <div className="rv-controles">
          <select className="rv-select" value={selectedAño} onChange={(e)=>{ setSelectedAño(parseInt(e.target.value)); setSelectedMes(0); }}>
            {años.map((a)=><option key={a} value={a}>{a}</option>)}
          </select>
          <select className="rv-select" value={selectedMes} onChange={(e)=>setSelectedMes(parseInt(e.target.value))}>
            <option value={0}>Año completo</option>
            {MESES.slice(1).map((m,i)=><option key={i+1} value={i+1}>{m}</option>)}
          </select>
        </div>
      </div>

      <div className="rv-body">
        {error   && <div className="rv-error">{error}</div>}
        {loading && data && <div className="rv-overlay">Actualizando…</div>}
        {data?.tipo === "anual"   && <VistaAnual   data={data.payload} onSelectMes={(mes)=>setSelectedMes(mes)} />}
        {data?.tipo === "mensual" && <VistaMensual reporte={data.payload} />}
      </div>
    </div>
  );
}