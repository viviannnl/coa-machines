import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Console } from "@/components/Console";
import { LANGS, isLang, lessonsOf, locate } from "@/lib/course";

export function generateStaticParams() {
  return LANGS.flatMap((lang) => lessonsOf(lang).map((l) => ({ lang, slug: l.slug })));
}

export default function LessonPage({ params }: PageProps<"/[lang]/lessons/[slug]">) {
  return (
    <Suspense fallback={<div className="console" />}>
      <Body params={params} />
    </Suspense>
  );
}

async function Body({ params }: { params: PageProps<"/[lang]/lessons/[slug]">["params"] }) {
  const { lang, slug } = await params;
  if (!isLang(lang) || !locate(lang, slug)) notFound();
  return <Console key={`${lang}/${slug}`} lang={lang} slug={slug} />;
}
