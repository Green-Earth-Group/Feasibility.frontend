import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ReportPrintPage } from "@/components/pages/ReportPrintPage";
import { buildReport, readPrintData } from "@/components/review/print";
import { fetchBackendPage } from "@/lib/api/backendPage";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** One backend request per page view (the title and the page both read it). */
const load = cache(async (id: string, pdfMode: boolean) => {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const page = await fetchBackendPage(`/project/${id}/print${pdfMode ? "?mode=pdf" : ""}`, (await cookies()).toString());
  if (page.location) redirect(page.location);
  const data = page.status === 200 && page.root ? readPrintData(page.root) : null;
  if (!data) notFound();
  return data;
});

async function args({ params, searchParams }: Props) {
  return { id: (await params).id, pdfMode: (await searchParams).mode === "pdf" };
}

/** The original's <title> is "Feasibility Report"; its script retitles the page once the report is built. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { id, pdfMode } = await args(props);
  const built = buildReport(await load(id, pdfMode));
  return { title: { absolute: built.empty ? "Feasibility Report" : built.title } };
}

/**
 * The backend's own /project/{id}/print decides who sees it and presents the project for that viewer (client or
 * admin copy); this app reads it back and builds the same document. ?mode=pdf is passed on unchanged.
 */
export default async function ReportPrint(props: Props) {
  const { id, pdfMode } = await args(props);
  return <ReportPrintPage data={await load(id, pdfMode)} pdfMode={pdfMode} />;
}
