// Generates public/beneficiarios-plantilla.xlsx and public/beneficiarios-prueba.xlsx.
// Run: node scripts/generate-import-templates.mjs
// The headers must match app/modules/students/constants/importTemplate.ts (a test checks it).
// Columns 1–7 are formatted as text (@) so Excel keeps leading zeros; the backend
// only accepts text cells in them.
import { writeFileSync } from "node:fs";
import { crc32 } from "node:zlib";

const HEADERS = [
  "Nombre completo", "Número de documento", "Correo electrónico", "Teléfono", "Colegio de procedencia",
  "NIT de la IES", "ID del programa", "Semestre actual", "Fecha de ingreso", "Año de cohorte",
];
const TEXT_COLUMNS = 7;
const TEMPLATE_ROWS = 1000; // backend limit of data rows

/** Rows of the dev sample, with the IES and programs of the backend seed (01-public.sql). */
const SAMPLE = [
  ["Lucía Jiménez", "0977006010", "hu006-excel-1@example.com", "3000001001", "Colegio de Prueba HU-006", "SIM-900001", "sim-prog-north-1", 1, "2026-01-19", 2026],
  ["Mateo Ríos", "0977006011", "hu006-excel-2@example.com", "3000001002", "Colegio de Prueba HU-006", "SIM-900002", "sim-prog-south-2", 2, "2026-01-19", 2026],
];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const col = (i) => String.fromCharCode(65 + i);

function sheet(rows) {
  const strings = [];
  const idx = (s) => { let i = strings.indexOf(s); if (i < 0) { i = strings.length; strings.push(s); } return i; };
  const xmlRows = rows.map((row, r) => {
    const cells = row.map((value, c) => {
      const ref = `${col(c)}${r + 1}`;
      const style = r === 0 ? 2 : c < TEXT_COLUMNS || typeof value === "string" ? 1 : 0;
      return typeof value === "number"
        ? `<c r="${ref}" s="${style}"><v>${value}</v></c>`
        : `<c r="${ref}" t="s" s="${style}"><v>${idx(value)}</v></c>`;
    }).join("");
    return `<row r="${r + 1}">${cells}</row>`;
  }).join("");
  const cols = HEADERS.map((_, c) => `<col min="${c + 1}" max="${c + 1}" width="${c === 0 || c === 2 || c === 4 ? 30 : 20}" customWidth="1"${c < TEXT_COLUMNS ? ' style="1"' : ""}/>`).join("");
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${xmlRows}</sheetData><dataValidations count="1"><dataValidation type="whole" allowBlank="1" sqref="H2:H${TEMPLATE_ROWS + 1}"><formula1>1</formula1><formula2>20</formula2></dataValidation></dataValidations></worksheet>`;
  const sst = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map((s) => `<si><t>${esc(s)}</t></si>`).join("")}</sst>`;
  return { sheetXml, sst };
}

const STATIC = {
  "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Beneficiarios" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  // cellXfs: 0 general · 1 text (@, numFmtId 49) · 2 header: bold text.
  "xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`,
};

/** Minimal ZIP writer (stored entries), enough for an .xlsx. */
function zip(files) {
  const local = [], central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text, "utf8"), nameBuf = Buffer.from(name, "utf8"), crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x0800, 6);
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    local.push(header, nameBuf, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBuf.length, 28); entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const centralBuf = Buffer.concat(central), end = Buffer.alloc(22);
  const count = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralBuf, end]);
}

function workbook(rows) {
  const { sheetXml, sst } = sheet(rows);
  return zip({ ...STATIC, "xl/worksheets/sheet1.xml": sheetXml, "xl/sharedStrings.xml": sst });
}

writeFileSync(new URL("../public/beneficiarios-plantilla.xlsx", import.meta.url), workbook([HEADERS]));
writeFileSync(new URL("../public/beneficiarios-prueba.xlsx", import.meta.url), workbook([HEADERS, ...SAMPLE]));
console.log("Plantillas generadas en public/.");
