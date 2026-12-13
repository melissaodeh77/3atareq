import { jsPDF } from "jspdf";

export function exportCertificatePdf(canvas: HTMLCanvasElement) {
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: [576, 720],
    compress: true,
  });
  pdf.setProperties({ title: "A Tareeq With You • Demonstration Certificate" });
  pdf.addImage(canvas, "PNG", 0, 0, 576, 720, undefined, "FAST");
  return pdf.output("blob");
}
