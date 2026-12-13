// lib/contractExtraction.ts
"use server";

import { PDFParse } from "pdf-parse";

/**
 * Extracts text from a PDF Buffer.
 * This runs on the server because pdf-parse is a Node.js library.
 */
export async function extractTextFromPDF(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: buffer });
  try {
    // An empty pageJoiner leaves out the default "-- 1 of N --" page markers.
    const data = await parser.getText({ pageJoiner: "" });
    return data.text;
  } catch (error) {
    console.error("PDF Extraction Error:", error);
    throw new Error("Failed to extract text from PDF");
  } finally {
    await parser.destroy();
  }
}

/**
 * Server action to handle file processing.
 */
export async function processContractFile(formData: FormData) {
  const file = formData.get("file") as File;
  if (!file) {
    throw new Error("No file provided");
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (file.type === "application/pdf") {
    return await extractTextFromPDF(buffer);
  } else if (file.type === "text/plain") {
    return buffer.toString("utf-8");
  } else {
    throw new Error("Unsupported file type");
  }
}
