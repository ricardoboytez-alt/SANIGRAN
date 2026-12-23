// GRAIN SAFETY CONTROL + GRAIN TECHNICAL ASSESSMENT — lógica de evaluación y bloqueos
// El sistema genera estimaciones económicas; NUNCA instrucciones operativas de aplicación.

export interface ChecklistFlags {
  grainInfo: boolean;
  quantity: boolean;
  facilityInfo: boolean;
  volume: boolean;
  infestationType: boolean;
  hermeticity: boolean;
  ambientConditions: boolean;
  accessibility: boolean;
  safetyConditions: boolean;
  personnelInfo: boolean;
  productDocumentation: boolean;
  emergencyPlan: boolean;
  riskAssessment: boolean;
}

export const CHECKLIST_LABELS: Record<keyof ChecklistFlags, string> = {
  grainInfo: 'Tipo de grano / producto capturado',
  quantity: 'Cantidad (toneladas, volumen o instalaciones)',
  facilityInfo: 'Tipo de instalación identificado',
  volume: 'Volumen estimado disponible',
  infestationType: 'Tipo de infestación registrado',
  hermeticity: 'Estado de hermeticidad conocido',
  ambientConditions: 'Condiciones ambientales relevantes registradas',
  accessibility: 'Accesibilidad del sitio verificada',
  safetyConditions: 'Condiciones de seguridad evaluadas',
  personnelInfo: 'Existencia de personal en el sitio registrada',
  productDocumentation: 'Documentación del producto fumigante disponible',
  emergencyPlan: 'Plan de emergencia definido',
  riskAssessment: 'Evaluación de riesgos realizada',
};

export interface QuoteForAssessment {
  tons: number;
  m3: number;
  facilityCount: number;
  facilityType?: string | null;
  volumeM3?: number | null;
  surfaceM2?: number | null;
  hermeticity?: string | null;
  structuralDamage?: boolean | null;
  safeAccess?: boolean | null;
  personnelPresent?: boolean | null;
  riskAssessment?: boolean | null;
  ambientNotes?: string | null;
  lotsCount: number;
  pestsCount: number;
}

export interface AssessmentResult {
  status: 'COMPLETA' | 'PENDIENTE_INSPECCION' | 'REQUIERE_ESPECIALIZADA' | 'NO_APTA' | 'NO_AUTORIZADA';
  flags: ChecklistFlags;
  missing: string[];
}

export function evaluateAssessment(q: QuoteForAssessment): AssessmentResult {
  const flags: ChecklistFlags = {
    grainInfo: q.lotsCount > 0,
    quantity: q.tons > 0 || q.m3 > 0 || q.facilityCount > 0,
    facilityInfo: !!q.facilityType && q.facilityType !== 'Otro',
    volume: (q.volumeM3 ?? 0) > 0 || (q.surfaceM2 ?? 0) > 0 || (q.tons > 0 && q.m3 > 0),
    infestationType: q.pestsCount > 0,
    hermeticity: !!q.hermeticity && q.hermeticity !== 'PENDIENTE_INSPECCION',
    ambientConditions: !!q.ambientNotes,
    accessibility: q.safeAccess === true,
    safetyConditions: q.riskAssessment === true,
    personnelInfo: q.personnelPresent !== null && q.personnelPresent !== undefined,
    productDocumentation: false, // se completa con validación documental del catálogo
    emergencyPlan: false, // se completa con confirmación del supervisor
    riskAssessment: q.riskAssessment === true,
  };

  const missing = (Object.keys(flags) as (keyof ChecklistFlags)[]).filter((k) => !flags[k]).map((k) => CHECKLIST_LABELS[k]);

  let status: AssessmentResult['status'] = 'PENDIENTE_INSPECCION';
  if (q.hermeticity === 'NO_APTA') {
    status = 'NO_APTA';
  } else if (q.structuralDamage || (q.facilityType?.startsWith('Silo') && q.hermeticity === 'NO_EVALUADA')) {
    status = 'REQUIERE_ESPECIALIZADA';
  } else if (missing.length === 0) {
    status = 'COMPLETA';
  }

  return { status, flags, missing };
}

// Bloqueos del sistema — una cotización solo puede validarse técnicamente si:
export function canValidate(status: AssessmentResult['status'], flags: ChecklistFlags): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (status === 'NO_APTA') reasons.push('La instalación presenta condiciones NO APTAS.');
  if (status === 'REQUIERE_ESPECIALIZADA') reasons.push('Requiere evaluación especializada antes de autorizar.');
  if (status === 'NO_AUTORIZADA') reasons.push('Evaluación marcada como no autorizada.');
  if (!flags.riskAssessment) reasons.push('No existe evaluación de riesgos.');
  if (!flags.productDocumentation) reasons.push('No existe documentación verificada del producto fumigante.');
  if (!flags.emergencyPlan) reasons.push('No existe plan de emergencia.');
  if (!flags.hermeticity) reasons.push('No se conoce el estado de hermeticidad.');
  if (!flags.safetyConditions) reasons.push('No se conocen las condiciones de seguridad del sitio.');
  return { ok: reasons.length === 0, reasons };
}

export const SAFETY_REMINDER =
  'Una cotización comercial NO constituye autorización para ejecutar una fumigación. Las dosis, concentraciones, tiempos de exposición, ventilación y liberación quedan bajo responsabilidad del personal técnico competente, conforme a la etiqueta vigente del producto autorizado y a la evaluación real del sitio.';
