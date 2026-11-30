import {
  ANNUAL_NOTE,
  DASHBOARD_NOTE,
  EXTRA_HELP_NOTE,
  GUIDED_STEPS,
  HEADLINE,
  HELP_HOURS_NOTE,
  HOURLY_RATE,
  KIT_INCLUDES,
  PACKAGE_EXAMPLE,
  PASS_THROUGH_NOTE,
  PITCH,
  QUOTE_NOTE,
  REFUND_RULE,
  RECEPTIONIST_EXTRA_MINUTE,
  RECEPTIONIST_MINUTES,
  STAY_WITH_YOU_NOTE,
  TUTORIAL_NOTE,
  formatUsd,
  type CatalogItem,
  type Kit,
  type KitId,
  type Money,
  type SetupId,
  type SizeId,
} from '@/lib/pricing'
import type { Locale } from './locale'

const notesEn = {
  headline: HEADLINE,
  pitch: PITCH,
  packageExample: PACKAGE_EXAMPLE,
  quoteNote: QUOTE_NOTE,
  dashboardNote: DASHBOARD_NOTE,
  tutorialNote: TUTORIAL_NOTE,
  stayWithYou: STAY_WITH_YOU_NOTE,
  annualNote: ANNUAL_NOTE,
  helpHours: HELP_HOURS_NOTE,
  extraHelp: EXTRA_HELP_NOTE,
  passThrough: PASS_THROUGH_NOTE,
  refund: REFUND_RULE,
  includes: [...KIT_INCLUDES] as string[],
  steps: GUIDED_STEPS.map((s) => ({ title: s.title, detail: s.detail })) as { title: string; detail: string }[],
}

const notesEs: typeof notesEn = {
  headline: 'Implementación desde $299. Planes mensuales desde $149.',
  pitch:
    'Arma un kit para tu negocio, agrega los servicios que quieras y envíalo para una cotización por escrito. Una persona de Yakini lo implementa contigo y se queda después de que entre en marcha, con una mesa de ayuda a la que puedes acudir cuando lo necesites.',
  packageExample:
    'Un ejemplo: un kit Small para food truck, con Quick Start, un sitio de plantilla y pedidos en línea, queda en $547 de implementación y $257 al mes ($299 + $99 + $149 de implementación, y $149 + $79 + $29 al mes), más el alojamiento, los mensajes de texto y el cobro con tarjeta, que te facturan esos proveedores.',
  quoteNote: 'Los totales de esta página son estimados. La cotización por escrito es la que vale.',
  dashboardNote:
    'El precio mensual de cada kit incluye el panel del dueño y del equipo, el portal de clientes y las herramientas de trabajo que se listan abajo. Un sitio web público es un servicio aparte, salvo que ya tengas uno y solo haya que enlazarlo.',
  tutorialNote:
    'Activar un tutorial de práctica que ya existe va incluido en cada kit de trabajo. Crear un tutorial nuevo para un giro que todavía no lo tiene se cotiza por separado.',
  stayWithYou:
    'La mayoría del software para negocios te entrega un acceso y te deja solo. Cada precio de Yakini incluye a una persona de verdad que lo implementa contigo y se queda después de que entre en marcha.',
  annualNote: 'Paga 11 meses y recibe 12, en las cuotas recurrentes de Yakini.',
  helpHours:
    'El soporte incluido es 30 minutos al mes de cambios o capacitación en Small; 1 hora al mes más una revisión trimestral de 30 minutos en Growing; y 2 horas al mes más una revisión mensual de 30 minutos en Larger. El horario de soporte es de lunes a viernes, de 9 a.m. a 5 p.m., hora de la Montaña. Los tiempos de respuesta son para la primera respuesta: en Small, correo en 2 días hábiles; en Growing, correo y mensaje de texto en 1 día hábil; en Larger, primera respuesta el mismo día y por teléfono. El tiempo no usado no se acumula.',
  extraHelp: 'El trabajo que pase del tiempo incluido cuesta $125 la hora, y hay que aprobarlo antes.',
  passThrough:
    'El alojamiento, la base de datos, el correo, la línea de mensajes de texto y el cobro de pagos se abren a nombre de tu negocio, para que todo se quede tuyo. Esos proveedores te facturan directo. Yakini no les pone un recargo. Los costos esperados de esos proveedores aparecen en tu cotización por escrito.',
  refund:
    'La cuota de implementación se devuelve completa hasta la llamada de inicio o 14 días después de que te registres, lo que ocurra primero. Después de eso, no es reembolsable.',
  includes: [
    'Panel del dueño y del equipo, en tu marca',
    'Portal de clientes y reservas en línea que tú confirmas',
    'Mensajes de texto del negocio, respuestas redactadas y una mesa de ayuda con una persona de verdad',
    'Cobro de facturas, respuesta por texto a llamadas perdidas, pedidos de reseña, campañas de seguimiento y un reporte mensual para el dueño',
    'Activar un tutorial de práctica que ya existe, cuando ese kit ya tiene uno. Crear un tutorial nuevo se cotiza por separado.',
  ],
  steps: [
    {
      title: 'Arma tu estimado y envíalo para una cotización',
      detail: 'Elige un kit, un tamaño, un nivel de implementación y los extras que quieras. Hoy no se toma una tarjeta. Una persona de Yakini lo revisa y te envía una cotización por escrito antes de empezar.',
    },
    {
      title: 'Llamada de inicio con tu persona de Yakini',
      detail: 'Unos 30 minutos. Conocemos cómo corre tu negocio hoy y acordamos lo primero que hay que resolver.',
    },
    {
      title: 'Lo implementamos contigo',
      detail: 'Tu panel, el portal de clientes y las herramientas de tu plan, a nombre de tu negocio. Tú apruebas cada paso. Si ese kit ya tiene un tutorial de práctica, lo activamos al entrar en marcha. Crear un tutorial nuevo se cotiza por separado.',
    },
    {
      title: 'Entra en marcha, y nos quedamos',
      detail: 'Tu plan mensual empieza. Tu persona de Yakini se queda, y la mesa de ayuda está siempre abierta.',
    },
  ],
}

export function pricingNotes(locale: Locale) {
  return locale === 'es' ? notesEs : notesEn
}

const pageEn = {
  eyebrow: 'PRICING · BUILD YOUR KIT',
  ctaEstimate: 'Build my estimate',
  ctaDemo: 'See a free demo of your kit',
  tagBuild: 'Build your estimate',
  h2Build: 'Choose a kit, a size, and the services you want.',
  beyondIncluded: (rate: number) => `Work beyond the included time is ${formatUsd(rate)} an hour, and must be approved first.`,
  tagIncludes: 'What’s in a kit',
  h2Includes: 'The owner and staff dashboard is included in every monthly kit price.',
  tagPlans: 'Monthly kit prices',
  h2Plans: 'Priced by the kind of business, and by size.',
  quoteOnly: 'Cannabis, home healthcare, and reentry are quote-only. Home healthcare and reentry are not sold until those kits are built.',
  thKit: 'Kit',
  tagLimits: 'Size limits',
  h2Limits: 'Staff logins, capacity, and support for each size.',
  thLimit: 'Limit',
  thPast: 'Past the limit',
  rowLogins: 'Staff logins',
  rowCapacity: 'Capacity',
  rowSupport: 'Support',
  rowTexts: 'Texting volume the plan is sized for',
  pastLogin: '$15 per extra login, per month',
  pastCapacity: 'Past Larger is a custom quote',
  pastSupport: (rate: number) => `Beyond included time: ${formatUsd(rate)}/hr, approved first`,
  segments: (n: number) => `${n.toLocaleString('en-US')} segments`,
  pastTexts:
    'You pay your texting provider directly for every text. If you regularly need more volume, a separate Yakini texting management fee can be quoted. Yakini does not mark up the provider bill.',
  tagSetup: 'Setup',
  h2Setup: (price: string) => `Setup from ${price}, with the final level confirmed in writing.`,
  tagHow: 'How it works',
  h2How: 'Four steps. One real person.',
  cancelAnytime: 'You can cancel the monthly plan any time.',
  footerEstimate: 'Build your estimate and send it for a quote →',
  footerOr: 'Or',
  footerDemo: 'see a free demo in your brand →',
  metaTitle: 'Plans and pricing · Yakini',
  metaDescription:
    'Setup from $299. Monthly plans from $149. Build a kit estimate, add the services you want, and send it for a written quote. Every kit includes the owner and staff dashboard.',
}

const pageEs: typeof pageEn = {
  eyebrow: 'PRECIOS · ARMA TU KIT',
  ctaEstimate: 'Armar mi estimado',
  ctaDemo: 'Ver una demo gratis de tu kit',
  tagBuild: 'Arma tu estimado',
  h2Build: 'Elige un kit, un tamaño y los servicios que quieras.',
  beyondIncluded: (rate: number) => `El trabajo que pase del tiempo incluido cuesta ${formatUsd(rate)} la hora, y hay que aprobarlo antes.`,
  tagIncludes: 'Qué incluye un kit',
  h2Includes: 'El panel del dueño y del equipo va incluido en el precio mensual de cada kit.',
  tagPlans: 'Precios mensuales del kit',
  h2Plans: 'El precio depende del giro y del tamaño.',
  quoteOnly: 'Cannabis, cuidado en el hogar y reinserción se cotizan aparte. Cuidado en el hogar y reinserción no se venden hasta que esos kits estén listos.',
  thKit: 'Kit',
  tagLimits: 'Límites por tamaño',
  h2Limits: 'Accesos del equipo, capacidad y soporte de cada tamaño.',
  thLimit: 'Límite',
  thPast: 'Si te pasas del límite',
  rowLogins: 'Accesos del equipo',
  rowCapacity: 'Capacidad',
  rowSupport: 'Soporte',
  rowTexts: 'Volumen de mensajes de texto para el que está pensado el plan',
  pastLogin: '$15 por cada acceso extra, al mes',
  pastCapacity: 'Más allá de Larger es una cotización a la medida',
  pastSupport: (rate: number) => `Si pasas del tiempo incluido: ${formatUsd(rate)}/hora, con aprobación previa`,
  segments: (n: number) => `${n.toLocaleString('es-MX')} segmentos`,
  pastTexts:
    'Tú le pagas directo a tu proveedor de mensajes de texto por cada mensaje. Si de forma habitual necesitas más volumen, se puede cotizar una cuota aparte de Yakini por administrar ese envío. Yakini no le pone un recargo a la factura del proveedor.',
  tagSetup: 'Implementación',
  h2Setup: (price: string) => `Implementación desde ${price}, con el nivel final confirmado por escrito.`,
  tagHow: 'Cómo funciona',
  h2How: 'Cuatro pasos. Una persona de verdad.',
  cancelAnytime: 'Puedes cancelar el plan mensual cuando quieras.',
  footerEstimate: 'Arma tu estimado y envíalo para una cotización →',
  footerOr: 'O',
  footerDemo: 've una demo gratis en tu marca →',
  metaTitle: 'Planes y precios · Yakini',
  metaDescription:
    'Implementación desde $299. Planes mensuales desde $149. Arma el estimado de un kit, agrega los servicios que quieras y envíalo para una cotización por escrito. Cada kit incluye el panel del dueño y del equipo.',
}

export function pricingPageCopy(locale: Locale) {
  return locale === 'es' ? pageEs : pageEn
}

const pickerEn = {
  groups: {
    website: 'Websites',
    addon: 'Kit add-ons',
    service: 'Operations Check, 90-Day Fix, Business Setup, custom builds',
    marketing: 'Marketing and video',
    academy: 'Academy and Founder’s Build',
  },
  chooseKit: '1. Choose a kit',
  fromMo: (price: string) => `From ${price}/mo`,
  quote: 'Quote',
  notSold: 'Not sold until the kit is built',
  chooseSize: '2. Choose a size',
  pickKit: 'Pick a kit',
  loginsCapacity: (seats: number, capacity: string) => `${seats} logins · ${capacity}`,
  sizeHint: (size: string, kit: string, capacity: string, support: string, seats: number, texts: string) =>
    `${size} for ${kit}: ${capacity}. ${support}. ${seats} staff logins; extra logins are $15/month. The plan is sized for ${texts} text segments; you pay your texting provider directly for every text. If you need more than this size includes, move up a size, or ask for a custom quote past Larger.`,
  sizeHintEmpty: 'Staff logins, capacity, and support come with the size you pick. If you need more than Larger includes, that is a custom quote.',
  kitNotReady: 'This kit is not sold as a published plan until it is built. You can still send a quote request.',
  chooseSetup: '3. Choose a setup level',
  setupHint: 'The final setup level is confirmed in the written quote. Quick Start is only available when an existing kit can be configured in three hours or less. Any setup can be split into three payments.',
  rush: 'Rush setup, +$150, to go live in two business days when there is capacity.',
  addServices: '4. Add services you want',
  extraLogins: 'Extra staff logins ($15/month each)',
  chooseWebsiteType: 'Choose your website type',
  websiteTypeHint: 'We build from a template for that type, in your brand.',
  sendTitle: '5. Send my build for a quote',
  sendHint: 'We will not send an automatic email. A Yakini person will follow up with a written quote.',
  name: 'Name',
  email: 'Email',
  phone: 'Phone',
  business: 'Business name',
  website: 'Website, if you have one',
  note: 'Anything we should know',
  sending: 'Sending…',
  send: 'Send my build for a quote',
  thanksTitle: 'We received your build.',
  thanksBody: 'A Yakini person will review it and send a written quote. Nothing is billed until you approve that quote.',
  yourEstimate: 'Your estimate',
  estimatedSetup: 'Estimated setup',
  estimatedMonthly: 'Estimated monthly',
  estimatedYearly: 'Estimated yearly (12 for 11)',
  annualWouldBe: (price: string) => `Annual prepay would be ${price}.`,
  from: 'From ',
  fromLower: 'from ',
  perMo: '/mo',
  perYr: '/yr',
  jump: 'Send this build for a quote',
  outside:
    'Outside services such as hosting, texting, and card processing are billed to you directly; expected costs are shown on the quote.',
  errName: 'Please add your name.',
  errEmail: 'Please add an email we can reach you at.',
  errKit: 'Please pick a kit, or tell us in the note if you are not sure.',
  errSend: 'Could not send your build. Please try again.',
  includedInKit: 'Included in your kit',
  setupWord: ' setup',
  included: 'Included',
  billedByProvider: 'Billed by the provider',
  usage: ' + usage',
  emptySummary: 'Add a kit or a service to see an estimate.',
}

const pickerEs: typeof pickerEn = {
  groups: {
    website: 'Sitios web',
    addon: 'Complementos del kit',
    service: 'Revisión de operaciones, arreglo de 90 días, Alta de negocio y desarrollos a medida',
    marketing: 'Mercadotecnia y video',
    academy: 'Academia y Construcción del fundador',
  },
  chooseKit: '1. Elige un kit',
  fromMo: (price: string) => `Desde ${price}/mes`,
  quote: 'Cotización',
  notSold: 'No se vende hasta que el kit esté listo',
  chooseSize: '2. Elige un tamaño',
  pickKit: 'Elige un kit',
  loginsCapacity: (seats: number, capacity: string) => `${seats} accesos · ${capacity}`,
  sizeHint: (size: string, kit: string, capacity: string, support: string, seats: number, texts: string) =>
    `${size} para ${kit}: ${capacity}. ${support}. ${seats} accesos de equipo; cada acceso extra cuesta $15 al mes. El plan está pensado para ${texts} segmentos de texto; tú le pagas directo a tu proveedor por cada mensaje. Si necesitas más de lo que incluye este tamaño, pasa al siguiente, o pide una cotización a la medida más allá de Larger.`,
  sizeHintEmpty: 'Los accesos del equipo, la capacidad y el soporte vienen con el tamaño que elijas. Si necesitas más de lo que incluye Larger, eso se cotiza a la medida.',
  kitNotReady: 'Este kit no se vende como un plan publicado hasta que esté listo. Aun así puedes pedir una cotización.',
  chooseSetup: '3. Elige un nivel de implementación',
  setupHint: 'El nivel final de implementación se confirma en la cotización por escrito. Quick Start solo está disponible cuando un kit existente se puede configurar en tres horas o menos. Cualquier implementación se puede dividir en tres pagos.',
  rush: 'Implementación urgente, +$150, para entrar en marcha en dos días hábiles cuando hay cupo.',
  addServices: '4. Agrega los servicios que quieras',
  extraLogins: 'Accesos extra del equipo ($15 al mes cada uno)',
  chooseWebsiteType: 'Elige el tipo de sitio web',
  websiteTypeHint: 'Lo armamos a partir de una plantilla de ese giro, en tu marca.',
  sendTitle: '5. Envía mi armado para una cotización',
  sendHint: 'No vamos a enviarte un correo automático. Una persona de Yakini te escribirá con una cotización por escrito.',
  name: 'Nombre',
  email: 'Correo',
  phone: 'Teléfono',
  business: 'Nombre del negocio',
  website: 'Sitio web, si tienes uno',
  note: 'Algo más que debamos saber',
  sending: 'Enviando…',
  send: 'Enviar mi armado para una cotización',
  thanksTitle: 'Recibimos tu armado.',
  thanksBody: 'Una persona de Yakini lo va a revisar y te enviará una cotización por escrito. No se cobra nada hasta que apruebes esa cotización.',
  yourEstimate: 'Tu estimado',
  estimatedSetup: 'Implementación estimada',
  estimatedMonthly: 'Mensual estimado',
  estimatedYearly: 'Anual estimado (12 por 11)',
  annualWouldBe: (price: string) => `El prepago anual quedaría en ${price}.`,
  from: 'Desde ',
  fromLower: 'desde ',
  perMo: '/mes',
  perYr: '/año',
  jump: 'Enviar este armado para una cotización',
  outside:
    'Servicios externos como el alojamiento, los mensajes de texto y el cobro con tarjeta te los facturan directo; los costos esperados aparecen en la cotización.',
  errName: 'Por favor, escribe tu nombre.',
  errEmail: 'Por favor, escribe un correo donde podamos localizarte.',
  errKit: 'Por favor, elige un kit, o cuéntanos en la nota si todavía no estás seguro.',
  errSend: 'No pudimos enviar tu armado. Inténtalo de nuevo, por favor.',
  includedInKit: 'Incluido en tu kit',
  setupWord: ' de implementación',
  included: 'Incluido',
  billedByProvider: 'Lo factura el proveedor',
  usage: ' + uso',
  emptySummary: 'Agrega un kit o un servicio para ver un estimado.',
}

export function pickerCopy(locale: Locale) {
  return locale === 'es' ? pickerEs : pickerEn
}

const kitNameEs: Record<string, string> = {
  'food-truck': 'Food truck',
  landlord: 'Arrendador',
  'real-estate': 'Bienes raíces',
  restaurant: 'Restaurante',
  'tree-lawn': 'Árboles y jardín',
  nonprofit: 'Organización sin fines de lucro',
  'training-school': 'Escuela de capacitación',
  trucking: 'Transporte de carga',
  oilfield: 'Campo petrolero',
  specialized: 'Operaciones especializadas',
  cannabis: 'Cannabis',
  'home-healthcare': 'Cuidado en el hogar',
  reentry: 'Reinserción',
}

const sizeNameEs: Record<SizeId, string> = { small: 'Small', growing: 'Growing', larger: 'Larger' }

const sizeSupportEs: Record<SizeId, string> = {
  small: '30 minutos al mes de cambios o capacitación. Correo; primera respuesta en 2 días hábiles. Lunes a viernes, de 9 a.m. a 5 p.m., hora de la Montaña. El tiempo no usado no se acumula.',
  growing: '1 hora al mes de cambios o capacitación, más una revisión trimestral de 30 minutos. Correo y mensaje de texto; primera respuesta en 1 día hábil. Lunes a viernes, de 9 a.m. a 5 p.m., hora de la Montaña. El tiempo no usado no se acumula.',
  larger: '2 horas al mes de cambios o capacitación, más una revisión mensual de 30 minutos. Primera respuesta el mismo día y por teléfono. Lunes a viernes, de 9 a.m. a 5 p.m., hora de la Montaña. El tiempo no usado no se acumula.',
}

const sizeCapacityEs: Record<SizeId, string> = {
  small: '1 sucursal, camión o cuadrilla, o hasta 10 unidades',
  growing: 'Hasta 3 sucursales, camiones o cuadrillas, o hasta 25 unidades',
  larger: 'Hasta 10 sucursales, camiones o cuadrillas, o hasta 50 unidades',
}

const kitCapacityEs: Record<string, Record<SizeId, string>> = {
  'food-truck': { small: '1 camión, 1 menú', growing: 'Hasta 3 camiones, misma marca', larger: 'Hasta 10 camiones' },
  landlord: { small: 'Hasta 10 unidades', growing: 'Hasta 25 unidades', larger: 'Hasta 50 unidades' },
  'real-estate': { small: '1 agente', growing: 'Hasta 3 agentes', larger: 'Hasta 10 agentes' },
  restaurant: { small: '1 sucursal', growing: 'Hasta 3 sucursales', larger: 'Hasta 10 sucursales' },
  'tree-lawn': { small: '1 cuadrilla', growing: 'Hasta 3 cuadrillas', larger: 'Hasta 10 cuadrillas' },
  nonprofit: { small: '1 programa', growing: 'Hasta 3 programas', larger: 'Hasta 10 programas' },
  'training-school': { small: '1 programa o sucursal, hasta 50 alumnos activos', growing: 'Hasta 3 programas o sucursales, hasta 150 alumnos', larger: 'Hasta 10 programas o sucursales, hasta 400 alumnos' },
  trucking: { small: '1 camión, 1 despachador', growing: 'Hasta 3 camiones', larger: 'Hasta 10 camiones' },
  oilfield: { small: '1 cuadrilla de campo', growing: 'Hasta 3 cuadrillas', larger: 'Hasta 10 cuadrillas' },
  specialized: { small: '1 operación o cuadrilla', growing: 'Hasta 3 cuadrillas', larger: 'Hasta 10 cuadrillas' },
  cannabis: { small: 'Se cotiza', growing: 'Se cotiza', larger: 'Se cotiza' },
  'home-healthcare': { small: 'Se cotiza cuando el kit esté listo', growing: 'Se cotiza cuando el kit esté listo', larger: 'Se cotiza cuando el kit esté listo' },
  reentry: { small: 'Se cotiza cuando el kit esté listo', growing: 'Se cotiza cuando el kit esté listo', larger: 'Se cotiza cuando el kit esté listo' },
}

const setupEs: Record<SetupId, { name: string; hours: string; summary: string }> = {
  quick: { name: 'Quick Start', hours: 'Hasta 3 horas', summary: 'Un kit existente configurado con tus datos, cuando el trabajo cabe en tres horas o menos.' },
  standard: { name: 'Standard', hours: 'Unas 6 horas', summary: 'Implementación completa y capacitación para el dueño. Activar un tutorial de práctica que ya existe ya va incluido en cada kit de trabajo, no es un extra solo de Standard.' },
  advanced: { name: 'Advanced', hours: 'Unas 12 horas', summary: 'Más flujos de trabajo, importación de datos y capacitación del equipo.' },
  custom: { name: 'Implementación de kit a la medida', hours: 'Desde 20 horas', summary: 'Varias sucursales o conexiones con otros sistemas, cotizado según el alcance.' },
}

const websiteTypeEs: Record<string, string> = {
  'restaurant-food-truck': 'Restaurante o food truck',
  service: 'Negocio de servicios',
  'real-estate': 'Bienes raíces',
  nonprofit: 'Organización sin fines de lucro',
  landlord: 'Arrendador o propiedad',
  training: 'Escuela de capacitación',
  other: 'Algo más',
}

const catalogEs: Record<string, { name: string; summary: string }> = {
  'website-simple': { name: 'Sitio de plantilla', summary: 'Tú eliges un tipo (restaurante o food truck, negocio de servicios, bienes raíces, organización sin fines de lucro, y otros) y lo armamos a partir de esa plantilla, en tu marca. Hasta 5 páginas, listo para celular, con 30 minutos de cambios de contenido cada mes. El alojamiento queda a tu nombre y te lo factura el anfitrión. Omite esto si ya tienes un sitio y solo hay que enlazarlo.' },
  'website-custom': { name: 'Sitio web a la medida', summary: 'Un sitio público totalmente a la medida, cotizado según el alcance. Alcance por escrito, 50% de anticipo. El cuidado mensual se cotiza después del lanzamiento, a menudo desde $149. Esto no es el sitio de plantilla, ni el panel del kit.' },
  ordering: { name: 'Pedidos en línea y pago por adelantado', summary: 'Menú, flujo de pedido y pago por adelantado en tu propia cuenta de cobros.' },
  receptionist: { name: 'Recepcionista telefónica', summary: `Contesta las llamadas con tu saludo y horario, toma recados y transfiere a una persona. Incluye ${RECEPTIONIST_MINUTES} minutos de voz al mes. Los minutos de más cuestan $${RECEPTIONIST_EXTRA_MINUTE.toFixed(2)} cada uno, y aparecen como una línea propia en tu factura, nunca como un recargo sobre una factura de un proveedor que ya pagaste.` },
  'course-portal': { name: 'Portal de cursos y aprendizaje', summary: 'Acceso de alumnos, lecciones, avance y listas de clase.' },
  'ai-tutor': { name: 'Tutor o asistente guiado', summary: 'Un asistente guiado dentro del portal de cursos. Cualquier cuota de uso aparece como una línea propia en la cotización, no como un porcentaje sobre una factura de un proveedor que ya pagaste. Requiere el portal de cursos.' },
  ecommerce: { name: 'Tienda en línea, catálogo sencillo', summary: 'Un catálogo pequeño y un pago en tu cuenta de cobros. Las tiendas más grandes se cotizan.' },
  'social-schedule': { name: 'Publicación en redes, solo programación', summary: 'Hasta cuatro publicaciones al mes, programadas a partir de lo que tú nos entregas, con tu visto bueno.' },
  'social-created': { name: 'Publicación en redes, cuatro piezas creadas', summary: 'Redactamos cuatro publicaciones al mes, una ronda de cambios, tu visto bueno y luego la programación.' },
  'business-setup': { name: 'Paquete de alta de negocio', summary: 'Son $495 más las cuotas estatales de registro. En el registro solo pagas esas dos cantidades. Los $495 cubren armar la LLC y dejar listos el dominio, el correo del negocio y la línea telefónica, todo a tu nombre. Yakini cubre el primer año del dominio y las cuotas de activación de teléfono o correo. El servicio mensual de correo y teléfono te lo facturan después, a tu nombre, esos proveedores.' },
  'domain-email': { name: 'Dominio propio y correo del negocio', summary: 'Registramos o conectamos un dominio, configuramos el correo y creamos un buzón. Tú les pagas directo a los proveedores de dominio y correo. Omite esto si ya viene en el Alta de negocio.' },
  'multi-location': { name: 'Sucursal extra', summary: 'Si necesitas más capacidad de la que incluye tu tamaño, pasa al siguiente, o pide una cotización a la medida más allá de Larger. Las sucursales extra no son un complemento estándar.' },
  'data-migration': { name: 'Migración de datos', summary: 'Importación de clientes, trabajos o archivos, a $125 la hora. Una hoja de cálculo limpia suele tomar de 1 a 3 horas.' },
  'extra-seat': { name: 'Acceso extra del equipo', summary: 'Cada acceso adicional de equipo, más allá de los que incluye tu tamaño: 3 en Small, 8 en Growing, 20 en Larger.' },
  'avatar-video': { name: 'Video de bienvenida', summary: 'Un video de bienvenida de 60 a 90 segundos, en tu marca. Videos adicionales: $99 cada uno.' },
  'listing-setup': { name: 'Alta de tu ficha en directorios', summary: 'Creamos o reclamamos tu ficha pública en mapas y búsquedas, y la enlazamos con los pedidos de reseña.' },
  'qr-menu': { name: 'Menú QR y códigos listos para imprimir', summary: 'Códigos QR que llevan a tu menú, reservas o pedidos, listos para imprimir.' },
  'second-processor': { name: 'Segundo procesador de pagos', summary: 'Conectamos un procesador adicional. Las comisiones de cobro las pagas tú directo.' },
  'number-port': { name: 'Portabilidad del número', summary: 'Pasamos un número de negocio que ya tienes a la línea de mensajes de texto, más cualquier cargo de la compañía telefónica.' },
  'extra-number': { name: 'Número de texto adicional', summary: 'Un segundo número. Tú pagas la cuota del número (unos $1.15 al mes).' },
  'accounting-sync': { name: 'Sincronización contable', summary: 'Enviamos facturas y cobros a tu programa de contabilidad, a $125 la hora. Suele tomar de 3 a 5 horas si ya existe un conector.' },
  compliance: { name: 'Cumplimiento y seguimiento de credenciales', summary: 'Seguimiento de credenciales y vencimientos, con una revisión para que no se asigne a un trabajo a alguien que no califica. Va incluido, sin costo extra, en los kits de transporte de carga, campo petrolero, operaciones especializadas y escuela de capacitación.' },
  'app-stores': { name: 'Publicación en tiendas de aplicaciones', summary: 'Publicamos la aplicación web instalable en las principales tiendas de teléfono, cotizado a $125 la hora. Tú pagas las cuotas de desarrollador de la tienda.' },
  'ops-check-standard': { name: 'Revisión de operaciones, una sucursal', summary: 'Un mapa por escrito de cómo corre el trabajo, el problema que más te cuesta, una lista de lo que debe quedar listo y un precio fijo para resolverlo. Para hasta 15 personas en una sucursal. Se acredita el 100% al siguiente paso si sigues adelante en un plazo de 60 días.' },
  'ops-check-multi': { name: 'Revisión de operaciones, varias sucursales', summary: 'El mismo diagnóstico para más de una sucursal, o de 16 a 60 personas. Se acredita el 100% si sigues adelante en un plazo de 60 días.' },
  'fix-10': { name: 'Arreglo de 90 días, hasta 10 personas', summary: 'Resolvemos un problema económico contra la lista de lo que debe quedar listo, en 90 días. Se paga en dos partes.' },
  'fix-25': { name: 'Arreglo de 90 días, 11–25 personas', summary: 'El mismo arreglo de 90 días para un equipo más grande. Se paga en dos partes.' },
  'fix-60': { name: 'Arreglo de 90 días, 26–60 personas', summary: 'El mismo arreglo de 90 días para una operación más grande. Se paga en dos partes.' },
  'custom-build': { name: 'Sistema a la medida', summary: 'Un sistema armado alrededor de tu negocio, no la configuración de un kit. Alcance por escrito, 50% de anticipo.' },
  'ad-short': { name: 'Un anuncio corto o filme para redes', summary: 'Un filme de 15 a 60 segundos.' },
  'ad-set': { name: 'Juego de cuatro anuncios cortos', summary: 'Cuatro cortos para campañas. Los juegos más grandes se cotizan.' },
  'class-free': { name: 'Clase gratis', summary: 'Cómo construir algo que te pertenezca. Menos de una hora, en inglés o en español.' },
  'workbook-short': { name: 'Cuaderno de trabajo, corto', summary: 'Un cuaderno de trabajo para descargar.' },
  'workbook-full': { name: 'Cuaderno de trabajo, completo', summary: 'El cuaderno de trabajo más amplio.' },
  'owners-circle': { name: 'Círculo de dueños', summary: 'Membresía mensual después del curso.' },
}

export function kitDisplayName(kit: Pick<Kit, 'id' | 'name'>, locale: Locale) {
  return locale === 'es' ? kitNameEs[kit.id] ?? kit.name : kit.name
}
export function sizeDisplayName(id: SizeId, englishName: string, locale: Locale) {
  return locale === 'es' ? sizeNameEs[id] : englishName
}
export function sizeSupport(id: SizeId, english: string, locale: Locale) {
  return locale === 'es' ? sizeSupportEs[id] : english
}
export function sizeCapacity(id: SizeId, english: string, locale: Locale) {
  return locale === 'es' ? sizeCapacityEs[id] : english
}
export function kitCapacity(kitId: KitId, sizeId: SizeId, english: string, locale: Locale) {
  return locale === 'es' ? kitCapacityEs[kitId]?.[sizeId] ?? english : english
}
export function setupDisplay(id: SetupId, locale: Locale) {
  return locale === 'es' ? setupEs[id] : null
}
export function websiteTypeName(id: string, english: string, locale: Locale) {
  return locale === 'es' ? websiteTypeEs[id] ?? english : english
}
export function catalogDisplay(item: CatalogItem, locale: Locale) {
  if (locale !== 'es') return { name: item.name, summary: item.summary }
  return catalogEs[item.id] ?? { name: item.name, summary: item.summary }
}

export function moneyLabelEs(price: Money | undefined, t: ReturnType<typeof pickerCopy>, suffix = ''): string {
  if (!price) return '—'
  if (price.kind === 'quote') return t.quote
  if (price.kind === 'pass-through') return t.billedByProvider
  if (price.kind === 'included') return t.included
  if (price.kind === 'usage') return `${formatUsd(price.amount)}${suffix}${t.usage}`
  const base = `${formatUsd(price.amount)}${suffix}`
  return price.kind === 'from' ? `${t.from}${base}` : base
}

export function itemPriceLabelLocalized(item: CatalogItem, locale: Locale, included: boolean): string {
  const t = pickerCopy(locale)
  if (included) return t.includedInKit
  if (locale === 'en') return '' // caller uses English helper
  const once = item.once ? moneyLabelEs(item.once, t) + (item.once.kind !== 'quote' && item.once.amount ? t.setupWord : '') : null
  const monthly = item.monthly ? moneyLabelEs(item.monthly, t, item.monthly.kind === 'pass-through' ? '' : t.perMo) : null
  return [once, monthly].filter(Boolean).join(' + ')
}

export function estimateSummaryLocalized(
  locale: Locale,
  estimate: { setup: number; monthly: number; annual: number; hasFrom: boolean; hasQuote: boolean },
): string {
  const t = pickerCopy(locale)
  if (locale === 'en') return ''
  const from = estimate.hasFrom ? t.fromLower : ''
  const parts = [
    estimate.setup ? `${from}${formatUsd(estimate.setup)} de implementación` : null,
    estimate.monthly ? `${estimate.hasFrom || estimate.hasQuote ? t.fromLower : ''}${formatUsd(estimate.monthly)} al mes` : estimate.hasQuote ? 'mensual por cotizar' : null,
    estimate.monthly ? `o ${formatUsd(estimate.annual)} al año (12 por 11)` : null,
  ].filter(Boolean)
  return parts.join(', ') || t.emptySummary
}
