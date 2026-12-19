import { Suspense } from "react";
import { redirect } from "next/navigation";
import { FIRST, LANGS, isLang } from "@/lib/course";

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export default function LangHome({ params }: PageProps<"/[lang]">) {
  return (
    <Suspense>
      <Go params={params} />
    </Suspense>
  );
}

async function Go({ params }: { params: PageProps<"/[lang]">["params"] }) {
  const { lang } = await params;
  redirect(`/${isLang(lang) ? lang : "en"}/lessons/${FIRST}`);
  return null;
}
