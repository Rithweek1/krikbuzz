export default function PlaceholderPage({ eyebrow, title, description }) {
  return (
    <section className="mx-auto max-w-2xl rounded-xl border border-slate-800/80 bg-gradient-to-b from-[#0d172a] to-[#091120] p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
        {eyebrow}
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-400">{description}</p>
    </section>
  );
}
