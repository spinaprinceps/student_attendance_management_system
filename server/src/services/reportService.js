import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { z } from "zod";
import { classRegister } from "./registerService.js";
import { analytics } from "./analyticsService.js";
import { dayjs, localDate } from "../utils/dateUtils.js";
import { env } from "../config/env.js";

const safe = (value) =>
  typeof value === "string" && /^[\s]*[=+\-@\t\r\n]/.test(value)
    ? "'" + value
    : value;
const percent = (value) =>
  value === null || value === undefined ? "N/A" : value.toFixed(2) + "%";
const totals = ["Present", "Absent", "Conducted", "Attendance", "Status"];
const marks = (row) => [
  row.present,
  row.absent,
  row.conducted,
  percent(row.percentage),
  row.compliant === null ? "N/A" : row.compliant ? "Compliant" : "Below 85%",
];

async function reportData(type, query, scope) {
  if (type === "class" || (type === "monthly" && query.classId)) {
    const { subject, sessions, rows } = await classRegister(
      query.classId,
      query,
    );
    return {
      title: subject.subjectName + " attendance",
      details: [
        subject.subjectCode,
        "Semester " + subject.semester,
        "Section " + subject.section,
        subject.academicYear,
      ]
        .filter(Boolean)
        .join(" · "),
      headers: [
        "USN",
        "Student",
        ...sessions.map((item) =>
          dayjs(item.startAt).tz(env.timezone).format("DD MMM HH:mm"),
        ),
        ...totals,
      ],
      rows: rows.map((row) => [
        row.student.usn,
        row.student.name,
        ...row.marks.map((value, index) =>
          value === "present"
            ? "P"
            : value === "absent"
              ? "A"
              : sessions[index].status === "cancelled"
                ? "×"
                : "—",
        ),
        ...marks(row),
      ]),
      sessionColumns: sessions.length,
    };
  }
  const data = await analytics(query, scope);
  if (type === "subject")
    return {
      title: "Subject attendance summary",
      headers: ["Subject", "Code", "Section", ...totals],
      rows: data.classStats.map((item) => [
        item.subjectName,
        item.subjectCode,
        item.section,
        ...marks(item),
      ]),
    };
  if (type === "session") {
    const names = new Map(
      data.classStats.map((item) => [String(item._id), item.subjectName]),
    );
    return {
      title: "Session attendance",
      headers: ["Subject", "Date", "Time", "Present", "Absent", "Eligible"],
      rows: data.sessions
        .filter(
          (item) => !query.sessionId || String(item._id) === query.sessionId,
        )
        .map((item) => [
          names.get(String(item.classId)),
          item.scheduleDate,
          dayjs(item.startAt).tz(env.timezone).format("HH:mm"),
          item.present || 0,
          (item.conducted || 0) - (item.present || 0),
          item.conducted || 0,
        ]),
    };
  }
  const shortage = type === "shortages";
  return {
    title: shortage
      ? "Attendance shortages"
      : type === "monthly"
        ? "Monthly attendance"
        : "Student attendance",
    headers: [
      "USN",
      "Student",
      ...totals,
      ...(shortage ? ["Required", "Remaining", "Maximum"] : []),
    ],
    rows: data.students
      .filter((item) => !shortage || item.compliant === false)
      .map((item) => [
        item.student.usn,
        item.student.name,
        ...marks(item),
        ...(shortage
          ? [item.required, item.remaining, percent(item.maximumPercentage)]
          : []),
      ]),
  };
}

function pdfBuffer(report, filterText) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 32,
      bufferPages: true,
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    const sections = report.sessionColumns
      ? Array.from(
          { length: Math.ceil(report.sessionColumns / 9) },
          (_, index) => [
            0,
            1,
            ...Array.from(
              { length: Math.min(9, report.sessionColumns - index * 9) },
              (_value, offset) => 2 + index * 9 + offset,
            ),
            ...totals.map(
              (_value, offset) => 2 + report.sessionColumns + offset,
            ),
          ],
        )
      : [report.headers.map((_value, index) => index)];
    let first = true;
    for (const columns of sections) {
      const width = (doc.page.width - 64) / columns.length;
      const draw = (values, y, heading) => {
        doc
          .font(heading ? "Helvetica-Bold" : "Helvetica")
          .fontSize(8)
          .fillColor(heading ? "#1e293b" : "#334155");
        columns.forEach((column, index) =>
          doc.text(String(values[column] ?? ""), 32 + index * width, y, {
            width: width - 4,
            height: 15,
            ellipsis: true,
            lineBreak: false,
          }),
        );
      };
      for (
        let offset = 0;
        offset < Math.max(1, report.rows.length);
        offset += 25
      ) {
        if (!first) doc.addPage();
        first = false;
        doc
          .font("Helvetica-Bold")
          .fontSize(18)
          .fillColor("#1e293b")
          .text(report.title, 32, 32);
        doc
          .font("Helvetica")
          .fontSize(9)
          .text(
            [
              report.details,
              "Generated " + localDate(),
              report.rows.length + " rows",
              filterText,
            ]
              .filter(Boolean)
              .join(" · "),
            32,
            60,
            { width: doc.page.width - 64 },
          );
        draw(report.headers, 90, true);
        report.rows
          .slice(offset, offset + 25)
          .forEach((row, index) => draw(row, 110 + index * 17, false));
      }
    }
    const pages = doc.bufferedPageRange();
    for (let index = 0; index < pages.count; index += 1) {
      doc.switchToPage(index);
      doc
        .font("Helvetica")
        .fontSize(8)
        .text(`Page ${index + 1} of ${pages.count}`, 32, doc.page.height - 48);
    }
    doc.end();
  });
}

export async function generateReport(type, query, scope) {
  const format = z
    .enum(["csv", "xlsx", "pdf"])
    .default("csv")
    .parse(query.format);
  const report = await reportData(type, query, scope);
  const filename =
    report.title.replace(/[^a-z\d]+/gi, "_") + "_" + localDate() + "." + format;
  const filterText = [
    query.from && "From " + query.from,
    query.to && "To " + query.to,
    query.subject,
    query.semester && "Semester " + query.semester,
    query.section && "Section " + query.section,
  ]
    .filter(Boolean)
    .join(" · ");
  if (format === "pdf")
    return {
      filename,
      contentType: "application/pdf",
      body: await pdfBuffer(report, filterText),
    };
  if (format === "csv") {
    const csv = (row) =>
      row
        .map(
          (value) =>
            '"' + String(safe(value) ?? "").replaceAll('"', '""') + '"',
        )
        .join(",");
    return {
      filename,
      contentType: "text/csv; charset=utf-8",
      body: Buffer.from(
        "\ufeff" + [report.headers, ...report.rows].map(csv).join("\r\n"),
      ),
    };
  }
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Attendance", {
    views: [{ state: "frozen", xSplit: 2, ySplit: 3 }],
  });
  sheet.addRow([safe(report.title), safe(report.details)]);
  sheet.addRow(["Generated " + localDate(), safe(filterText)]);
  sheet.addRow(report.headers);
  sheet.getRow(3).font = { bold: true };
  report.headers.forEach((_value, index) => {
    sheet.getColumn(index + 1).width = index < 2 ? 25 : 17;
  });
  for (const values of report.rows) {
    const row = sheet.addRow(values.map(safe));
    if (report.sessionColumns)
      for (let index = 3; index < 3 + report.sessionColumns; index += 1) {
        const cell = row.getCell(index);
        if (cell.value === "P" || cell.value === "A")
          cell.font = {
            color: { argb: cell.value === "P" ? "FF047857" : "FFB91C1C" },
          };
      }
  }
  return {
    filename,
    contentType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    body: Buffer.from(await book.xlsx.writeBuffer()),
  };
}
