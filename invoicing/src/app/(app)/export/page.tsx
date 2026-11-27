import { PageTitle } from '@/components/ui';
import { today } from '@/lib/dates';

export default function ExportPage() {
  const t = today();
  return (
    <>
      <PageTitle title="Export pro účetní" />
      <form method="get" action="/api/export" className="card max-w-2xl space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div><label className="label" htmlFor="from">Vystaveno od</label><input id="from" name="from" type="date" required defaultValue={`${t.slice(0, 8)}01`} className="input" /></div>
          <div><label className="label" htmlFor="to">Vystaveno do</label><input id="to" name="to" type="date" required defaultValue={t} className="input" /></div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button name="format" value="pohoda" className="btn btn-primary">Pohoda XML</button>
          <button name="format" value="isdoc" className="btn">ISDOC (ZIP)</button>
          <button name="format" value="pdf" className="btn">PDF faktury (ZIP)</button>
          <button name="format" value="csv" className="btn">Přehled CSV</button>
        </div>
      </form>
      <div className="mt-4 max-w-2xl space-y-2 text-sm text-muted">
        <p><strong className="text-ink">Pohoda XML</strong>: jeden soubor se všemi vystavenými fakturami za období. V Pohodě: Soubor → Datová komunikace → XML import/export. Čísla faktur se přenášejí beze změny.</p>
        <p><strong className="text-ink">ISDOC</strong>: český standard elektronické faktury. Načte jej Pohoda, Money S3 i další účetní systémy.</p>
        <p>Stornované faktury se do Pohoda XML, ISDOC a PDF nezahrnují. V přehledu CSV jsou uvedeny se stavem „stornováno“.</p>
        <p>Před prvním ostrým importem pošlete účetní jeden zkušební soubor a ověřte předkontaci a číselnou řadu.</p>
      </div>
    </>
  );
}
