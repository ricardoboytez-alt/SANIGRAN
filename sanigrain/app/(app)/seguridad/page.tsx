import { SAFETY_REMINDER } from '@/lib/safety';
import { getSession } from '@/lib/auth';
import { PageHeader, Card, Icon, Badge } from '@/components/ui';
import { SecurityAuditLog } from '@/components/SecurityAuditLog';
import { DataBackup } from '@/components/DataBackup';

const BLOQUEOS = [
  'No existe evaluación de riesgos',
  'No se conoce el producto fumigante',
  'No existe documentación del producto',
  'El uso propuesto no está validado',
  'No existe responsable técnico',
  'La instalación no ha sido evaluada',
  'Existen condiciones incompatibles con el procedimiento',
  'No existe plan de emergencia',
  'Se desconoce la condición de seguridad del sitio',
];

const EVALUACIONES = [
  'Identificación de peligros', 'Evaluación de riesgos', 'Personal competente', 'Acceso controlado',
  'Delimitación de áreas', 'Señalización', 'Comunicación de riesgos', 'Equipo de protección indicado',
  'Documentación del producto', 'Plan de emergencia', 'Procedimientos de respuesta', 'Control de accesos',
  'Verificación de condiciones de seguridad', 'Documentación de liberación',
];

const PROCESOS = [
  { name: 'Proceso A — Inspección previa', detail: 'Cliente, instalación, producto, lote, tonelaje, plagas observadas, evidencias, condiciones estructurales y observaciones.' },
  { name: 'Proceso B — Evaluación de almacenamiento', detail: 'Tipo de silo o bodega, condiciones generales, hermeticidad evaluada, accesibilidad, ventilación, instalaciones comunicadas y seguridad.' },
  { name: 'Proceso C — Planeación técnica', detail: 'Evaluación de riesgos, procedimiento seleccionado, producto autorizado propuesto, personal responsable, documentación, medidas de seguridad y condiciones de suspensión.' },
  { name: 'Proceso D — Control y documentación', detail: 'Folio de servicio, fecha, lote, responsable, producto documentado, registro correspondiente, evidencias y resultados documentales.' },
  { name: 'Proceso E — Cierre y seguimiento', detail: 'Documentación final, evaluación de liberación por personal competente, autorización, incidencias, recomendaciones y próxima inspección.' },
];

export default async function SeguridadPage() {
  const session = await getSession();
  const isAdmin = session?.role === 'ADMIN';

  return (
    <div className="sg-fade-up space-y-5 max-w-4xl">
      <PageHeader
        title="GRAIN SAFETY CONTROL"
        subtitle="Módulo obligatorio de seguridad operativa — la fumigación se trata como actividad de alto riesgo"
      />

      <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 flex gap-2">
        <Icon name="warn" className="w-5 h-5 shrink-0" />
        <span>
          <b>Aviso crítico:</b> la fumigación de granos y madera puede involucrar sustancias de toxicidad aguda elevada, como los fumigantes que liberan fosfina. Ninguna función del sistema sustituye la evaluación técnica ni la autorización de personal competente.
        </span>
      </div>

      <Card className="p-5">
        <h3 className="font-bold text-cobalt-900 mb-3">Evaluaciones obligatorias</h3>
        <div className="grid sm:grid-cols-2 gap-2">
          {EVALUACIONES.map((e) => (
            <div key={e} className="flex items-center gap-2 text-sm text-slate-700">
              <span className="w-5 h-5 rounded-full bg-acid-300 text-cobalt-950 flex items-center justify-center shrink-0"><Icon name="check" className="w-3 h-3" /></span>
              {e}
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5 border-red-200">
        <h3 className="font-bold text-red-800 mb-1">Bloqueos del sistema</h3>
        <p className="text-sm text-slate-500 mb-3">No se permite marcar un servicio como técnicamente autorizado cuando:</p>
        <ul className="space-y-1.5">
          {BLOQUEOS.map((b) => (
            <li key={b} className="flex items-center gap-2 text-sm text-slate-700">
              <span className="w-5 h-5 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0 font-bold">×</span>
              {b}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge className="bg-red-100 text-red-700">El vendedor puede guardar una estimación preliminar</Badge>
          <Badge className="bg-cobalt-100 text-cobalt-800">Siempre identificada como pendiente de validación técnica</Badge>
        </div>
        <p className="text-[12px] text-slate-600 mt-3 leading-relaxed">{SAFETY_REMINDER}</p>
      </Card>

      <Card className="p-5">
        <h3 className="font-bold text-cobalt-900 mb-3">Biblioteca de procedimientos (documentación operativa)</h3>
        <div className="space-y-2">
          {PROCESOS.map((p) => (
            <div key={p.name} className="rounded-lg border border-slate-200 p-3">
              <p className="text-sm font-bold text-cobalt-800">{p.name}</p>
              <p className="text-xs text-slate-500 mt-0.5">{p.detail}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-400 mt-3">
          Los procedimientos completos de aplicación y liberación se mantienen en documentación operativa controlada, accesible únicamente a personal autorizado.
        </p>
      </Card>

      {isAdmin && (
        <>
          <DataBackup />
          <SecurityAuditLog />
        </>
      )}

      {!isAdmin && session && (
        <p className="text-[11px] text-slate-400 px-1">
          La bitácora de seguridad del sistema está disponible únicamente para el rol ADMIN.
        </p>
      )}
    </div>
  );
}
