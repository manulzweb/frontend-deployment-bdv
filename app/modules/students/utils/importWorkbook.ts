import { strFromU8, strToU8, unzipSync, zipSync, type Unzipped } from "fflate";
import { apiImportHeader } from "../constants/importTemplate";

const invalid = () => new Error("No se pudo leer el Excel. Revisa el archivo o descarga de nuevo la plantilla.");

function unpack(bytes: Uint8Array) {
  let budget = 8 * 1024 * 1024;
  const names = new Set<string>();
  try {
    return unzipSync(bytes, { filter({ name, originalSize }) {
      budget -= originalSize;
      if (budget < 0 || names.size >= 256 || names.has(name) || name === "__proto__") throw invalid();
      names.add(name);
      return true;
    } });
  } catch {
    throw invalid();
  }
}

function xml(files: Unzipped, path: string) {
  if (!files[path]) throw invalid();
  const source = strFromU8(files[path]);
  if (source.includes("<!DOCTYPE")) throw invalid();
  const doc = new DOMParser().parseFromString(source, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw invalid();
  return doc;
}

function elements(node: Document | Element, name: string) {
  return Array.from(node.getElementsByTagNameNS("*", name));
}

function firstSheet(files: Unzipped) {
  const sheet = elements(xml(files, "xl/workbook.xml"), "sheet")[0];
  if (!sheet) throw invalid();
  const id = Array.from(sheet.attributes).find(attr => attr.localName === "id")?.value;
  const relations = xml(files, "xl/_rels/workbook.xml.rels");
  const target = elements(relations, "Relationship").find(rel => rel.getAttribute("Id") === id)?.getAttribute("Target");
  if (!target || !/^(?:\/xl\/)?worksheets\/[\w-]+\.xml$/.test(target)) throw invalid();
  return target.startsWith("/") ? target.slice(1) : "xl/" + target;
}

function readText(cell: Element, strings: string[]) {
  if (elements(cell, "f").length) return null;
  if (cell.getAttribute("t") === "inlineStr") return elements(cell, "t").map(t => t.textContent).join("").trim();
  const index = elements(cell, "v")[0]?.textContent;
  return cell.getAttribute("t") === "s" && index && /^\d+$/.test(index) ? strings[Number(index)]?.trim() : null;
}

// Do not edit the shared string table: other cells may point to the same entry.
function writeText(cell: Element, value: string) {
  const inline = cell.ownerDocument.createElementNS(cell.namespaceURI, "is");
  const text = cell.ownerDocument.createElementNS(cell.namespaceURI, "t");
  text.textContent = value;
  inline.append(text);
  cell.setAttribute("t", "inlineStr");
  cell.replaceChildren(inline);
}

function columns(row: Element) {
  let index = 0;
  return elements(row, "c").map(cell => {
    const letters = cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
    if (letters) index = [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
    else index++;
    return { index, cell };
  });
}

type Institution = { taxId: string; id: string };

/** Convert once so validation and registration receive exactly the same bytes. */
export async function prepareWorkbook(file: File, getInstitutions: () => Promise<Institution[]>) {
  const files = unpack(new Uint8Array(await file.arrayBuffer()));
  const path = firstSheet(files);
  const sheet = xml(files, path);
  const [header, ...rows] = elements(sheet, "row");
  if (!header) throw invalid();
  const strings = files["xl/sharedStrings.xml"]
    ? elements(xml(files, "xl/sharedStrings.xml"), "si").map(si => elements(si, "t").map(t => t.textContent).join(""))
    : [];
  let nitColumn: number | undefined;
  let changed = false;
  for (const { index, cell } of columns(header)) {
    const label = readText(cell, strings);
    const key = label && apiImportHeader(label);
    if (!key) continue;
    if (key === "iesId") nitColumn = index;
    writeText(cell, key);
    changed = true;
  }
  if (!changed) return file;
  if (nitColumn !== undefined) {
    const institutions = await getInstitutions();
    const ids = new Map(institutions.map(ies => [ies.taxId.trim().toUpperCase(), ies.id]));
    for (const row of rows) {
      const entry = columns(row).find(column => column.index === nitColumn);
      if (!entry) continue;
      const nit = readText(entry.cell, strings);
      // A missing lookup must fail row validation, never pass a raw NIT as an ID.
      if (nit) writeText(entry.cell, ids.get(nit.toUpperCase()) ?? " ");
    }
  }
  files[path] = strToU8(new XMLSerializer().serializeToString(sheet));
  const bytes = zipSync(files, { level: 3 });
  if (bytes.length > 2 * 1024 * 1024) throw new Error("El archivo convertido supera los 2 MB.");
  return new File([new Uint8Array(bytes)], file.name, { type: file.type });
}
