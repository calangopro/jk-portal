import { Skeleton } from "@/components/ui/states";

/** Espera da tela de custo de produção, com a forma dela: quatro cartões, a conta e os grupos de gasto. */
export default function Carregando() {
  return (
    <div data-painel-largo role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Carregando o custo de produção</span>
      <header>
        <Skeleton className="h-3 w-16" />
        <Skeleton className="mt-3 h-9 w-72" />
        <Skeleton className="mt-4 h-4 w-full max-w-xl" />
      </header>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass h-[8.5rem] animate-pulse rounded-[18px]" />
        ))}
      </div>
      <div className="glass mt-4 h-16 max-w-3xl animate-pulse rounded-[14px]" />
      <div className="mt-10 space-y-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="glass h-40 animate-pulse rounded-[16px]" style={{ opacity: 1 - i * 0.22 }} />
        ))}
      </div>
    </div>
  );
}
