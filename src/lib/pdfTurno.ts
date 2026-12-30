"use client";

import { fechaLarga, hora, precio, tiempo } from "@/lib/format";
import { LOCAL } from "@/lib/local";
import { describirEvento, type EventoTurno, type ResumenTurno } from "@/lib/turnos";

/** Genera y descarga el PDF del cierre de turno (jsPDF se carga solo al pedirlo). */
export async function descargarPdfTurno(r: ResumenTurno, eventos: EventoTurno[], nombre: (id: string | null) => string) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const finY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const ROJO: [number, number, number] = [179, 38, 30];
  const TINTA: [number, number, number] = [30, 27, 22];
  const t = r.turno;
  const tot = r.totales;

  // encabezado tipo comanda
  doc.setFillColor(...ROJO);
  doc.rect(0, 0, 210, 6, "F");
  doc.setTextColor(...TINTA);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text(LOCAL.nombre.toUpperCase(), 14, 20);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(`${LOCAL.bajada} - Resumen de turno`, 14, 27);
  doc.setFontSize(10);
  doc.text(`${fechaLarga(t.iniciado_en)}`, 14, 35);
  doc.text(
    `Inicio ${hora(t.iniciado_en)}${t.iniciado_por ? ` (${t.iniciado_por})` : ""}  -  Cierre ${
      t.cerrado_en ? `${hora(t.cerrado_en)}${t.cerrado_por ? ` (${t.cerrado_por})` : ""}` : "en curso"
    }  -  Duración ${tiempo(t.duracion_min)}`,
    14,
    41,
  );

  autoTable(doc, {
    startY: 48,
    theme: "grid",
    head: [["Facturado", "Vendido", "Ticket promedio", "Mesas cerradas", "Comensales"]],
    body: [[precio(tot.facturado), precio(tot.vendido), precio(tot.ticket_promedio), String(tot.mesas_cerradas), String(tot.comensales)]],
    headStyles: { fillColor: TINTA, fontSize: 9 },
    bodyStyles: { fontSize: 13, fontStyle: "bold", halign: "center" },
  });
  autoTable(doc, {
    startY: finY() + 3,
    theme: "grid",
    head: [["Mesas abiertas", "Pedidos", "Ítems", "Cuentas pedidas", "Cocina (prom.)"]],
    body: [[String(tot.mesas_abiertas), String(tot.pedidos), String(tot.items), String(tot.cuentas_pedidas), `${tot.cocina_prom_min} min`]],
    headStyles: { fillColor: [79, 72, 60], fontSize: 9 },
    bodyStyles: { fontSize: 11, halign: "center" },
  });
  if (r.abiertas_al_cierre > 0) {
    doc.setTextColor(...ROJO);
    doc.setFontSize(9);
    doc.text(`Atención: ${r.abiertas_al_cierre} mesa(s) quedaron abiertas al cierre.`, 14, finY() + 6);
    doc.setTextColor(...TINTA);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Por mozo", 14, finY() + 13);
  autoTable(doc, {
    startY: finY() + 16,
    theme: "striped",
    head: [["Mozo", "Pedidos", "Mesas cerradas", "Vendido", "Facturado"]],
    body: r.por_mozo.map((m) => [m.mozo, String(m.pedidos), String(m.mesas_cerradas), precio(m.vendido), precio(m.facturado)]),
    headStyles: { fillColor: ROJO },
    columnStyles: { 3: { halign: "right" }, 4: { halign: "right" } },
  });

  doc.setFont("helvetica", "bold");
  doc.text("Productos más vendidos", 14, finY() + 10);
  autoTable(doc, {
    startY: finY() + 13,
    theme: "striped",
    head: [["Producto", "Cantidad", "Monto"]],
    body: r.productos.map((p) => [p.nombre, String(p.cantidad), precio(p.monto)]),
    headStyles: { fillColor: ROJO },
    columnStyles: { 1: { halign: "center" }, 2: { halign: "right" } },
  });

  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Movimientos del turno", 14, 18);
  autoTable(doc, {
    startY: 22,
    theme: "plain",
    head: [["Hora", "Movimiento"]],
    body: eventos.map((e) => [hora(e.creado_en), describirEvento(e, nombre)]),
    headStyles: { fillColor: TINTA, textColor: 255 },
    styles: { fontSize: 9, cellPadding: 1.5 },
    columnStyles: { 0: { cellWidth: 18, font: "courier" } },
  });

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Comandas · ${LOCAL.nombre} · página ${i} de ${paginas}`, 14, 290);
  }

  const d = new Date(t.iniciado_en);
  const nombreArchivo = `turno-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}-${String(
    d.getHours(),
  ).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}.pdf`;
  doc.save(nombreArchivo);
}
