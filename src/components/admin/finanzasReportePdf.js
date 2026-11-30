// Reportes en PDF de Mis Finanzas Personales: el mes entero o el año entero,
// en un PDF de verdad (texto, no una foto de la pantalla) que se descarga.
//
// Se arma en el navegador con lo que la pantalla ya cargó: NO hay endpoint
// aparte y nada se recalcula. Las filas de las dos escaleras llegan ya armadas
// desde el panel del mes / el reporte anual, así el PDF dice exactamente lo
// mismo que la pantalla.
//
// jsPDF y autotable se cargan recién al tocar el botón (import dinámico), y la
// fuente también: las de fábrica de jsPDF no tienen el "₡", así que se usa
// Inter (public/fonts, licencia libre OFL).
import { formatCRC, MESES } from "./adminUtils";
import { formatCRCsigned, formatPct, esAhorro } from "./finanzasComunes";

// ─── colores y medidas ──────────────────────────────────────────────────────
const TINTA = [29, 29, 27];
const GRIS = [119, 117, 111];
const GRIS_OSC = [85, 83, 78];
const FONDO = [246, 245, 242];
const LINEA = [231, 229, 224];
const LINEA_FUERTE = [201, 198, 191];
const ROJO = [179, 38, 30];
const VERDE = [30, 122, 60];
const BARRA = [138, 135, 127];

const M = 42;                // margen
const FUENTE = "Inter";

// ─── utilidades ─────────────────────────────────────────────────────────────
const fechaCorta = (f) =>
  f
    ? new Date(f).toLocaleDateString("es-CR", { day: "2-digit", month: "2-digit", timeZone: "America/Costa_Rica" })
    : "";

const hoyLargo = () =>
  new Date().toLocaleString("es-CR", {
    day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "America/Costa_Rica",
  });

const usd = (n) =>
  "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const nombreMesDe = (m) => m?.nombreMes || MESES[(m?.mes || 1) - 1];
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// ─── el documento ───────────────────────────────────────────────────────────
// Envuelve jsPDF con lo que repiten los dos reportes: la "y" por donde va,
// títulos de sección, cajas y tablas con el mismo estilo.
const crearHoja = ({ jsPDF, autoTable, fuentes }, titulo, sobre) => {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.addFileToVFS("Inter-Regular.ttf", fuentes.regular);
  doc.addFont("Inter-Regular.ttf", FUENTE, "normal");
  doc.addFileToVFS("Inter-Bold.ttf", fuentes.bold);
  doc.addFont("Inter-Bold.ttf", FUENTE, "bold");
  doc.setFont(FUENTE, "normal");
  doc.setProperties({ title: titulo, subject: sobre, creator: "Mis Finanzas Personales" });

  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  const W = ancho - M * 2;
  const h = { doc, W, y: M };

  const texto = (s, x, y, { tam = 9.5, color = TINTA, negrita = false, align } = {}) => {
    doc.setFont(FUENTE, negrita ? "bold" : "normal");
    doc.setFontSize(tam);
    doc.setTextColor(...color);
    doc.text(String(s), x, y, align ? { align } : undefined);
  };
  h.texto = texto;

  // Si lo que sigue no cabe, página nueva.
  h.asegurar = (alt) => {
    if (h.y + alt > alto - 48) { doc.addPage(); h.y = M; }
  };

  // Cabecera
  texto(sobre.toUpperCase(), M, h.y + 8, { tam: 8, color: GRIS });
  texto(titulo, M, h.y + 34, { tam: 24, negrita: true });
  texto(`Generado el ${hoyLargo()}`, M, h.y + 52, { tam: 9, color: GRIS });
  doc.setDrawColor(...TINTA);
  doc.setLineWidth(1.5);
  doc.line(M, h.y + 64, M + W, h.y + 64);
  h.y += 88;

  h.seccion = (t, alt = 70) => {
    h.asegurar(alt);
    texto(t.toUpperCase(), M, h.y, { tam: 8.5, color: GRIS_OSC, negrita: true });
    h.y += 8;
  };

  h.parrafo = (s, { tam = 9, color = GRIS_OSC, caja = false } = {}) => {
    doc.setFont(FUENTE, "normal");
    doc.setFontSize(tam);
    const lineas = doc.splitTextToSize(s, W - (caja ? 24 : 0));
    const alt = lineas.length * tam * 1.35 + (caja ? 18 : 4);
    h.asegurar(alt);
    if (caja) {
      doc.setFillColor(...FONDO);
      doc.roundedRect(M, h.y, W, alt, 3, 3, "F");
    }
    doc.setTextColor(...color);
    doc.text(lineas, M + (caja ? 12 : 0), h.y + (caja ? 9 : 0) + tam, { lineHeightFactor: 1.35 });
    h.y += alt + 10;
  };

  // Cajas grises con un número grande: los dos bolsillos, el ritmo del año.
  h.cajas = (items, { grande = true } = {}) => {
    const gap = 12;
    const n = items.length;
    const w = (W - gap * (n - 1)) / n;
    const alt = grande ? 66 : 58;
    h.asegurar(alt + 10);
    items.forEach((it, i) => {
      const x = M + i * (w + gap);
      doc.setFillColor(...FONDO);
      doc.roundedRect(x, h.y, w, alt, 3, 3, "F");
      texto(it.que, x + 12, h.y + 17, { tam: 8.5, color: GRIS_OSC });
      texto(it.valor, x + 12, h.y + (grande ? 41 : 37), {
        tam: grande ? 19 : 14, negrita: true, color: it.rojo ? ROJO : TINTA,
      });
      if (it.pie) {
        doc.setFont(FUENTE, "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(...GRIS);
        doc.text(doc.splitTextToSize(it.pie, w - 24)[0], x + 12, h.y + alt - 9);
      }
    });
    h.y += alt + 8;
  };

  // Tabla con el estilo de la casa. `opts` va directo a autoTable.
  h.tabla = (opts) => {
    autoTable(doc, {
      theme: "plain",
      startY: h.y,
      margin: { left: M, right: M, top: M, bottom: 48 },
      styles: {
        font: FUENTE, fontSize: 9, textColor: TINTA, cellPadding: { top: 5, bottom: 5, left: 4, right: 4 },
        lineColor: LINEA, lineWidth: { bottom: 0.5 }, overflow: "linebreak",
      },
      headStyles: {
        font: FUENTE, fontStyle: "bold", fontSize: 7, textColor: GRIS,
        lineColor: LINEA_FUERTE, lineWidth: { bottom: 0.8 },
      },
      ...opts,
    });
    h.y = doc.lastAutoTable.finalY + 6;
  };

  // Pie de página en todas: qué es y "página x de n".
  h.terminar = () => {
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.setDrawColor(...LINEA);
      doc.setLineWidth(0.5);
      doc.line(M, alto - 32, M + W, alto - 32);
      texto(`Mis Finanzas Personales · ${titulo}`, M, alto - 20, { tam: 7.5, color: GRIS });
      texto(`Página ${i} de ${n}`, M + W, alto - 20, { tam: 7.5, color: GRIS, align: "right" });
    }
    return doc;
  };

  return h;
};

// ─── piezas que comparten mes y año ─────────────────────────────────────────
const montoFila = (f) => (f.signo ? `${f.signo} ${formatCRC(f.monto)}` : formatCRCsigned(f.monto));

// Una escalera: { que, nota?, monto, signo? } por fila, cierra en el total.
// `lectura` es una fila extra DESPUÉS del total (el "Podés gastar hasta").
const filasEscalera = (filas, totalQue, totalMonto, lectura) => {
  const body = [];
  const sinLinea = { lineWidth: { bottom: 0 } };
  const notaCelda = (s) => [{
    content: s, colSpan: 2,
    styles: { fontSize: 7.5, textColor: GRIS, cellPadding: { top: 0, bottom: 5, left: 4, right: 4 } },
  }];
  filas.forEach((f) => {
    const st = f.nota ? sinLinea : {};
    body.push([{ content: f.que, styles: st }, { content: montoFila(f), styles: { ...st, halign: "right" } }]);
    if (f.nota) body.push(notaCelda(f.nota));
  });
  const total = {
    fontStyle: "bold", fontSize: 10, lineColor: TINTA, lineWidth: { top: 1.2, bottom: 0 },
    cellPadding: { top: 7, bottom: 5, left: 4, right: 4 },
  };
  body.push([
    { content: totalQue, styles: total },
    { content: formatCRCsigned(totalMonto), styles: { ...total, halign: "right", textColor: (totalMonto || 0) < 0 ? ROJO : TINTA } },
  ]);
  if (lectura) {
    const st = { textColor: GRIS_OSC, lineWidth: { bottom: 0 } };
    body.push([{ content: lectura.que, styles: st }, { content: formatCRC(lectura.monto), styles: { ...st, halign: "right" } }]);
    if (lectura.nota) body.push(notaCelda(lectura.nota));
  }
  return body;
};

// Las dos escaleras, una al lado de la otra.
const dosEscaleras = (h, izq, der) => {
  const gap = 22;
  const w = (h.W - gap) / 2;
  h.asegurar(200);
  const y0 = h.y;
  const finales = [izq, der].map((e, i) => {
    h.y = y0;
    h.texto(e.titulo.toUpperCase(), M + i * (w + gap), y0, { tam: 8.5, color: GRIS_OSC, negrita: true });
    h.y = y0 + 8;
    h.tabla({
      body: e.body,
      pageBreak: "avoid",
      margin: { left: M + i * (w + gap), right: M + (1 - i) * (w + gap), top: M, bottom: 48 },
      tableWidth: w,
      columnStyles: { 1: { halign: "right", cellWidth: 92 } },
    });
    return h.y;
  });
  h.y = Math.max(...finales) + 14;
};

// Desglose por categoría con una barrita gris bajo el nombre.
const tablaCategorias = (h, titulo, items, vacio = "Nada en este período.") => {
  const filas = [...(items || [])].sort((a, b) => (b.total || 0) - (a.total || 0));
  // Las tablas cortas van enteras (con su título) en una sola página: así el
  // "Total" nunca queda solo arriba de la hoja siguiente.
  const corta = filas.length <= 10;
  h.seccion(titulo, corta ? 50 + (filas.length + 2) * 30 : 70);
  if (!filas.length) { h.y += 6; h.parrafo(vacio, { color: GRIS }); return; }
  const suma = filas.reduce((s, it) => s + (Number(it.total) || 0), 0);
  const max = Number(filas[0].total) || 1;
  const conBarra = { cellPadding: { top: 5, bottom: 10, left: 4, right: 4 } };
  const total = { fontStyle: "bold", lineColor: TINTA, lineWidth: { top: 1.2, bottom: 0 } };
  h.tabla({
    ...(corta ? { pageBreak: "avoid" } : {}),
    head: [["Categoría", "Veces", "%", "Total"]],
    body: [
      ...filas.map((it) => {
        const pct = it.porcentaje != null ? Number(it.porcentaje) : suma ? ((it.total || 0) / suma) * 100 : 0;
        return [
          { content: it.categoria, styles: conBarra, ratio: (Number(it.total) || 0) / max },
          { content: it.cantidad ?? "", styles: { ...conBarra, textColor: GRIS } },
          { content: formatPct(pct), styles: { ...conBarra, textColor: GRIS } },
          { content: formatCRC(it.total), styles: conBarra },
        ];
      }),
      [{ content: "Total", styles: total }, { content: "", styles: total }, { content: "", styles: total },
        { content: formatCRC(suma), styles: total }],
    ],
    columnStyles: { 1: { halign: "right", cellWidth: 50 }, 2: { halign: "right", cellWidth: 56 }, 3: { halign: "right", cellWidth: 92 } },
    didParseCell: (d) => { if (d.section === "head" && d.column.index > 0) d.cell.styles.halign = "right"; },
    didDrawCell: (d) => {
      const ratio = d.cell.raw?.ratio;
      if (d.section !== "body" || d.column.index !== 0 || ratio == null) return;
      const x = d.cell.x + 4;
      const y = d.cell.y + d.cell.height - 7;
      const w = d.cell.width - 16;
      h.doc.setFillColor(...LINEA);
      h.doc.rect(x, y, w, 2.5, "F");
      h.doc.setFillColor(...BARRA);
      h.doc.rect(x, y, Math.max(1.5, w * ratio), 2.5, "F");
    },
  });
  h.y += 12;
};

const TIPO_TXT = { ingreso: "Entró", egreso: "Salió", retiro_ahorro: "Sacaste del ahorro" };
const tipoMov = (m) => {
  if (m.tipo === "egreso" && esAhorro(m.categoria)) return "Ahorraste";
  if (m.tipo === "egreso" && m.fondo === "ahorro") return "Pagaste con ahorros";
  if (m.tipo === "ingreso" && m.fondo === "ahorro") return "Entró al ahorro";
  return TIPO_TXT[m.tipo] || m.tipo;
};

const tablaMovimientos = (h, movs) => {
  const lista = [...(movs || [])].sort(
    (a, b) => new Date(a.fecha || a.createdAt) - new Date(b.fecha || b.createdAt),
  );
  h.seccion(`Todos los movimientos (${lista.length})`);
  if (!lista.length) { h.y += 6; h.parrafo("No hay movimientos.", { color: GRIS }); return; }
  h.tabla({
    head: [["Fecha", "Qué", "Categoría", "Detalle", "Monto"]],
    styles: {
      font: FUENTE, fontSize: 8, textColor: TINTA, cellPadding: { top: 4, bottom: 4, left: 4, right: 4 },
      lineColor: LINEA, lineWidth: { bottom: 0.5 }, overflow: "linebreak",
    },
    body: lista.map((m) => {
      const entra = m.tipo === "ingreso" || m.tipo === "retiro_ahorro";
      const detalle = [
        m.descripcion,
        m.persona ? `con ${m.persona}` : "",
        m.bolsaAhorro ? `de ${m.bolsaAhorro}` : "",
        m.moneda === "USD" && m.montoOriginal ? `${usd(m.montoOriginal)} a ₡${m.tipoCambio}` : "",
      ].filter(Boolean).join(" · ");
      return [
        { content: fechaCorta(m.fecha || m.createdAt), styles: { textColor: GRIS } },
        tipoMov(m),
        m.categoria,
        { content: detalle, styles: { textColor: GRIS_OSC } },
        { content: `${entra ? "+" : "−"} ${formatCRC(m.monto)}`, styles: { textColor: entra ? VERDE : TINTA } },
      ];
    }),
    columnStyles: {
      0: { cellWidth: 36 }, 1: { cellWidth: 82 }, 2: { cellWidth: 96 }, 4: { halign: "right", cellWidth: 74 },
    },
    didParseCell: (d) => { if (d.section === "head" && d.column.index === 4) d.cell.styles.halign = "right"; },
  });
};

// ─── EL MES ─────────────────────────────────────────────────────────────────
export const construirPdfMes = (libs, {
  mes, anio, resumen, movs, filasPlata, filasAhorro, puedoGastar, prestamos,
}) => {
  const h = crearHoja(libs, `${MESES[mes - 1]} ${anio}`, "Mis finanzas · reporte del mes");
  const d = resumen?.desglose || {};
  const egresos = d.egreso || [];
  const gastos = egresos.filter((it) => !esAhorro(it.categoria));
  const apartados = egresos.filter((it) => esAhorro(it.categoria));
  const deben = (prestamos?.personas || []).filter((p) => (p.pendiente || 0) > 0);

  h.cajas([
    { que: "Tu plata", valor: formatCRCsigned(resumen?.saldoFinal), rojo: (resumen?.saldoFinal || 0) < 0, pie: "lo que tenés a mano" },
    { que: "Tus ahorros", valor: formatCRCsigned(resumen?.ahorroAcumulado), pie: "lo que tenés apartado" },
  ]);
  h.y += 14;
  dosEscaleras(
    h,
    { titulo: "Tu plata del mes", body: filasEscalera(filasPlata, "Te queda", resumen?.saldoFinal, puedoGastar) },
    { titulo: "Tus ahorros", body: filasEscalera(filasAhorro, "Tenés ahorrado", resumen?.ahorroAcumulado) },
  );

  tablaCategorias(h, "En qué se fue la plata", gastos, "No hubo gastos este mes.");
  tablaCategorias(h, "De dónde vino la plata", d.ingreso, "No entró plata este mes.");
  if (apartados.length) tablaCategorias(h, "Lo que apartaste", apartados);
  if ((d.gastoAhorro || []).length) tablaCategorias(h, "Lo que pagaste con tus ahorros", d.gastoAhorro);

  if (deben.length) {
    h.seccion("Te deben");
    const total = { fontStyle: "bold", lineColor: TINTA, lineWidth: { top: 1.2, bottom: 0 } };
    h.tabla({
      body: [
        ...deben.map((p) => [p.persona, formatCRC(p.pendiente)]),
        [{ content: "Total", styles: total }, { content: formatCRC(prestamos.totalTeDeben), styles: total }],
      ],
      columnStyles: { 1: { halign: "right", cellWidth: 92 } },
    });
    h.y += 12;
  }

  tablaMovimientos(h, movs);
  return h.terminar();
};

// ─── EL AÑO ─────────────────────────────────────────────────────────────────
// `data` es lo que manda GET /resumen-anual; las filas de las escaleras llegan
// armadas desde FinanzasReporteAnual.jsx.
export const construirPdfAnio = (libs, { anio, data, filasPlata, filasAhorro, saldoFinal, enCurso }) => {
  const h = crearHoja(libs, `Tu año ${anio}`, "Mis finanzas · reporte del año");
  const t = data?.totales || {};
  const prom = data?.promedios || {};
  const dest = data?.destacados || {};
  const comp = data?.comparativo || null;
  const meses = data?.meses || [];
  const tasa = Number(t.tasaAhorro) || 0;
  const mesesConMov = prom.mesesConMovimiento || 0;
  const total = { fontStyle: "bold", lineColor: TINTA, lineWidth: { top: 1.2, bottom: 0 } };

  if (enCurso) {
    h.parrafo(
      `${anio} va en curso: llevás ${plural(mesesConMov, "mes anotado", "meses anotados")}, así que estos son los números de lo que va del año, no de un año entero.`,
      { caja: true, color: TINTA },
    );
  }

  h.cajas([
    { que: "Tu plata", valor: formatCRCsigned(saldoFinal), rojo: (saldoFinal || 0) < 0,
      pie: enCurso ? "lo que tenés a mano hoy" : `lo que te quedó a mano al cerrar ${anio}` },
    { que: "Tus ahorros", valor: formatCRCsigned(data?.ahorroFinalAnio),
      pie: `entre las dos tenés ${formatCRCsigned(data?.patrimonioFinal)}` },
  ]);
  h.y += 14;
  dosEscaleras(
    h,
    { titulo: `Tu plata en ${anio}`, body: filasEscalera(filasPlata, enCurso ? "Tenés a mano" : `Al cerrar ${anio}`, saldoFinal) },
    { titulo: `Tus ahorros en ${anio}`, body: filasEscalera(filasAhorro, "Tenés ahorrado", data?.ahorroFinalAnio) },
  );

  h.seccion("Tu ritmo", 80);
  h.y += 6;
  const pieProm = `promedio de ${plural(mesesConMov, "mes anotado", "meses anotados")}`;
  h.cajas([
    { que: "Entró por mes", valor: formatCRC(prom.ingresos), pie: pieProm },
    { que: "Gastaste por mes", valor: formatCRC(prom.gastos), pie: pieProm },
    { que: "De cada ₡100 que entraron", valor: `${tasa < 0 ? "se fueron" : "guardaste"} ₡${Math.round(Math.abs(tasa))}`,
      rojo: tasa < 0, pie: `${formatCRCsigned(t.ahorroNeto)} quedaron en tus ahorros` },
  ], { grande: false });
  h.y += 14;

  // Los 12 meses + el total tienen que entrar juntos: filas más bajas y, si
  // igual no caben, la tabla entera pasa a la página siguiente.
  h.seccion("Mes por mes", 220);
  const n = (v, extra = {}) => ({ content: v, styles: { halign: "right", ...extra } });
  // Meses seguidos sin anotar van en una sola fila ("Enero a mayo").
  const tramos = [];
  meses.forEach((m) => {
    const ult = tramos[tramos.length - 1];
    if (m.registrado === false && ult?.sin) ult.hasta = m;
    else tramos.push(m.registrado === false ? { sin: true, desde: m, hasta: m } : { mes: m });
  });
  const nombreTramo = (tr) =>
    tr.desde === tr.hasta ? nombreMesDe(tr.desde) : `${nombreMesDe(tr.desde)} a ${nombreMesDe(tr.hasta).toLowerCase()}`;
  h.tabla({
    pageBreak: "avoid",
    styles: {
      font: FUENTE, fontSize: 8.5, textColor: TINTA, cellPadding: { top: 3.5, bottom: 3.5, left: 4, right: 4 },
      lineColor: LINEA, lineWidth: { bottom: 0.5 }, overflow: "linebreak",
    },
    head: [["Mes", "Entró", "Gastaste", "Ahorraste", "Sobró", "Te quedó"]],
    body: [
      ...tramos.map((tr) => {
        const m = tr.mes;
        return tr.sin
          ? [nombreTramo(tr), { content: "sin anotar", colSpan: 5, styles: { textColor: GRIS } }]
          : [
              nombreMesDe(m),
              n(formatCRC(m.totalIngresos)),
              n(formatCRC(m.totalGastos)),
              n(formatCRC(m.totalAhorro)),
              n(formatCRCsigned(m.balanceMes), (m.balanceMes || 0) < 0 ? { textColor: ROJO } : {}),
              n(formatCRCsigned(m.saldoFinal)),
            ];
      }),
      [
        { content: "Total", styles: total },
        n(formatCRC(t.totalIngresos), total),
        n(formatCRC(t.totalGastos), total),
        n(formatCRC(t.totalAhorro), total),
        n(formatCRCsigned(t.balance), total),
        n(formatCRCsigned(saldoFinal), total),
      ],
    ],
    didParseCell: (d) => { if (d.section === "head" && d.column.index > 0) d.cell.styles.halign = "right"; },
  });
  h.y += 12;

  tablaCategorias(h, `En qué se fue la plata en ${anio}`, data?.desglose?.gasto);
  tablaCategorias(h, `De dónde vino la plata en ${anio}`, data?.desglose?.ingreso);
  tablaCategorias(h, `Lo que apartaste en ${anio}`, data?.desglose?.ahorro);
  if ((data?.desglose?.gastoAhorro || []).length) tablaCategorias(h, "Lo que pagaste con tus ahorros", data.desglose.gastoAhorro);
  if ((data?.desglose?.retiro || []).length) tablaCategorias(h, "Lo que sacaste del ahorro", data.desglose.retiro);

  const destacados = [
    ["El mes que más entró", dest.mesMasIngresos, formatCRC],
    ["El mes que más gastaste", dest.mesMasCaro, formatCRC],
    ["El mes que más ahorraste", dest.mesMasAhorro, formatCRC],
    ["El mes que más te sobró", dest.mejorMes, formatCRCsigned],
    ["El mes que más pagaste con tus ahorros", dest.mesMasGastoDesdeAhorro, formatCRC],
    ["El mes que más sacaste del ahorro", dest.mesMasRetiro, formatCRC],
  ].filter(([, x]) => x);
  if (destacados.length || dest.categoriaTopGasto) {
    h.seccion("Lo que más pesó", 60 + (destacados.length + 1) * 26);
    h.tabla({
      pageBreak: "avoid",
      body: [
        ...destacados.map(([que, x, f]) => [que, nombreMesDe(x), f(x.monto)]),
        ...(dest.categoriaTopGasto
          ? [["Lo que más se llevó tu plata", dest.categoriaTopGasto.categoria, formatCRC(dest.categoriaTopGasto.total)]]
          : []),
      ],
      columnStyles: { 0: { textColor: GRIS_OSC }, 2: { halign: "right", cellWidth: 92 } },
    });
    if ((dest.mesesEnRojo || []).length) {
      h.y += 4;
      h.parrafo(
        `Meses en que gastaste más de lo que entró: ${dest.mesesEnRojo.map((m) => `${nombreMesDe(m)} (${formatCRCsigned(m.balance)})`).join(" · ")}. Ese hueco lo tapaste con lo que traías de antes.`,
      );
    }
    h.y += 12;
  }

  if (comp) {
    const varTxt = (v) => (v == null || !Number.isFinite(Number(v)) ? "" : `${v > 0 ? "+" : ""}${formatPct(v)}`);
    h.seccion(`${anio} contra ${comp.anio}`);
    h.tabla({
      head: [["", String(comp.anio), String(anio), "Cambio"]],
      body: [
        ["Entró", n(formatCRC(comp.totalIngresos)), n(formatCRC(t.totalIngresos)), n(varTxt(comp.variacion?.ingresos))],
        ["Gastaste", n(formatCRC(comp.totalGastos)), n(formatCRC(t.totalGastos)), n(varTxt(comp.variacion?.gastos))],
        ["Se quedó ahorrado", n(formatCRCsigned(comp.ahorroNeto ?? comp.totalAhorro)),
          n(formatCRCsigned(t.ahorroNeto ?? t.totalAhorro)), n(varTxt(comp.variacion?.ahorro))],
      ],
      didParseCell: (d) => { if (d.section === "head" && d.column.index > 0) d.cell.styles.halign = "right"; },
    });
    h.parrafo(
      `${anio} tiene ${plural(mesesConMov, "mes anotado", "meses anotados")} y ${comp.anio} tiene ${comp.mesesConMovimiento || 0}.${enCurso ? ` Como ${anio} todavía va en curso, la comparación es parcial.` : ""}`,
      { color: GRIS },
    );
  }

  return h.terminar();
};

// ─── en el navegador ────────────────────────────────────────────────────────
let fuentesCache = null;
const aBase64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const cargarLibs = async () => {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  if (!fuentesCache) {
    const [regular, bold] = await Promise.all(
      ["/fonts/Inter_400Regular.ttf", "/fonts/Inter_700Bold.ttf"].map(async (u) => {
        const r = await fetch(u);
        if (!r.ok) throw new Error(`No se pudo cargar la fuente ${u}`);
        return aBase64(await r.arrayBuffer());
      }),
    );
    fuentesCache = { regular, bold };
  }
  return { jsPDF, autoTable, fuentes: fuentesCache };
};

export const descargarPdfMes = async (datos) => {
  const doc = construirPdfMes(await cargarLibs(), datos);
  doc.save(`finanzas-${MESES[datos.mes - 1].toLowerCase()}-${datos.anio}.pdf`);
};

export const descargarPdfAnio = async (datos) => {
  const doc = construirPdfAnio(await cargarLibs(), datos);
  doc.save(`finanzas-${datos.anio}.pdf`);
};
