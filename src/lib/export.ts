import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export type CellValue = string | number | boolean | null | undefined;

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel Injection)
 * when strings start with =, +, -, @, tab, or carriage return.
 */
export function sanitizeSpreadsheetCell(value: CellValue): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  let idx = 0;
  while (idx < str.length && (str.charCodeAt(idx) <= 0x20 || /\s/.test(str[idx]))) {
    idx += 1;
  }
  const firstVisible = str[idx];
  if (
    firstVisible === "=" ||
    firstVisible === "+" ||
    firstVisible === "-" ||
    firstVisible === "@"
  ) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvField(value: CellValue): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvContent(headers: string[], rows: CellValue[][]): string {
  const headerLine = headers.map((h) => escapeCsvField(h)).join(",");
  const bodyLines = rows.map((row) => row.map((cell) => escapeCsvField(cell)).join(","));
  // UTF-8 BOM ensures Excel renders ₹ and accented characters cleanly.
  return `\uFEFF${[headerLine, ...bodyLines].join("\r\n")}`;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsvFile(
  fileName: string,
  headers: string[],
  rows: CellValue[][]
): void {
  const csv = buildCsvContent(headers, rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerBlobDownload(blob, fileName.endsWith(".csv") ? fileName : `${fileName}.csv`);
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function columnIndexToLetters(index: number): string {
  let col = index + 1;
  let result = "";
  while (col > 0) {
    const rem = (col - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    col = Math.floor((col - 1) / 26);
  }
  return result;
}

function columnLettersToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

export function downloadXlsxFile(
  fileName: string,
  sheetName: string,
  headers: string[],
  rows: CellValue[][]
): void {
  const safeSheetName = sheetName.replace(/[\\/*?:[\]]/g, "").slice(0, 31) || "Report";
  const allRows: CellValue[][] = [headers, ...rows];

  const colsXml = headers
    .map((h, idx) => {
      const maxLen = Math.min(
        44,
        Math.max(
          12,
          h.length + 4,
          ...rows.slice(0, 50).map((r) => String(r[idx] ?? "").length + 3)
        )
      );
      return `<col min="${idx + 1}" max="${idx + 1}" width="${maxLen}" customWidth="1"/>`;
    })
    .join("");

  const sheetRowsXml = allRows
    .map((row, rowIdx) => {
      const rNum = rowIdx + 1;
      const isHeader = rowIdx === 0;
      const cellsXml = row
        .map((val, colIdx) => {
          const ref = `${columnIndexToLetters(colIdx)}${rNum}`;
          const styleAttr = isHeader ? ' s="1"' : "";
          if (typeof val === "number" && Number.isFinite(val)) {
            return `<c r="${ref}" t="n"${styleAttr}><v>${val}</v></c>`;
          }
          const strVal = sanitizeSpreadsheetCell(val);
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(strVal)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join("");

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(safeSheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${sheetRowsXml}</sheetData>
</worksheet>`;

  const zipped = zipSync({
    "[Content_Types].xml": strToU8(contentTypesXml),
    "_rels/.rels": strToU8(rootRelsXml),
    "xl/workbook.xml": strToU8(workbookXml),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRelsXml),
    "xl/styles.xml": strToU8(stylesXml),
    "xl/worksheets/sheet1.xml": strToU8(sheetXml),
  });

  const blob = new Blob([zipped.slice().buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerBlobDownload(blob, fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`);
}

export function parseCsvText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(current.trim());
      current = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(current.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      current = "";
    } else if (ch === "\n") {
      row.push(current.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      current = "";
    } else {
      current += ch;
    }
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

export function excelSerialToIsoDate(serial: number): string {
  // Excel 1900 epoch (adjusting for 1900 leap year bug)
  const utcDays = Math.floor(serial - 25569);
  const dt = new Date(utcDays * 86_400_000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB safety limit for demo imports
const MAX_XLSX_COLUMNS = 256;

export async function parseSpreadsheetFile(file: File): Promise<string[][]> {
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error("Spreadsheet exceeds the 5 MB demo upload limit.");
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".csv")) {
    const text = await file.text();
    return parseCsvText(text);
  }

  if (!lower.endsWith(".xlsx")) {
    throw new Error("Unsupported file format. Please upload a .csv or .xlsx file.");
  }

  const buffer = await file.arrayBuffer();
  const archive = unzipSync(new Uint8Array(buffer));
  const parser = new DOMParser();

  // Read sharedStrings if present
  const sharedStrings: string[] = [];
  const sharedFile = archive["xl/sharedStrings.xml"];
  if (sharedFile) {
    const sharedDoc = parser.parseFromString(strFromU8(sharedFile), "application/xml");
    const siNodes = Array.from(sharedDoc.getElementsByTagName("si"));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName("t"));
      sharedStrings.push(tNodes.map((t) => t.textContent ?? "").join(""));
    }
  }

  // Locate first worksheet numerically (sheet1.xml before sheet2.xml, sheet10.xml)
  const sheetKey =
    Object.keys(archive)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(/sheet(\d+)\.xml$/i.exec(a)?.[1] ?? 0);
        const nb = Number(/sheet(\d+)\.xml$/i.exec(b)?.[1] ?? 0);
        return na - nb;
      })[0] ?? "xl/worksheets/sheet1.xml";

  const sheetBytes = archive[sheetKey];
  if (!sheetBytes) {
    throw new Error("Could not locate worksheet data inside the .xlsx file.");
  }

  const sheetDoc = parser.parseFromString(strFromU8(sheetBytes), "application/xml");
  const rowNodes = Array.from(sheetDoc.getElementsByTagName("row"));
  const matrix: string[][] = [];

  for (const rowNode of rowNodes) {
    const cells = Array.from(rowNode.getElementsByTagName("c"));
    const rowArr: string[] = [];
    for (let fallbackIdx = 0; fallbackIdx < cells.length; fallbackIdx += 1) {
      const cell = cells[fallbackIdx];
      const ref = cell.getAttribute("r") ?? "";
      const colMatch = /^([A-Z]+)/i.exec(ref);
      const colIdx = Math.min(
        MAX_XLSX_COLUMNS - 1,
        colMatch ? columnLettersToIndex(colMatch[1].toUpperCase()) : fallbackIdx
      );
      if (colIdx < 0) continue;
      const cellType = cell.getAttribute("t") ?? "";

      let textVal = "";
      if (cellType === "s") {
        const idxStr = cell.getElementsByTagName("v")[0]?.textContent ?? "";
        const sIdx = Number(idxStr);
        textVal = Number.isFinite(sIdx) ? (sharedStrings[sIdx] ?? "") : "";
      } else if (cellType === "inlineStr") {
        const tNodes = Array.from(cell.getElementsByTagName("t"));
        textVal = tNodes.map((t) => t.textContent ?? "").join("");
      } else if (cellType === "b") {
        const v = cell.getElementsByTagName("v")[0]?.textContent ?? "";
        textVal = v === "1" ? "true" : "false";
      } else {
        textVal = cell.getElementsByTagName("v")[0]?.textContent ?? "";
      }

      while (rowArr.length <= colIdx) rowArr.push("");
      rowArr[colIdx] = textVal.trim();
    }
    if (rowArr.some((c) => c.length > 0)) {
      matrix.push(rowArr);
    }
  }

  return matrix;
}
