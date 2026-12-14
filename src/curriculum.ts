import { addDays, dateKey, parseDate } from './domain'
import type { StudyNode } from './planning'

const curriculum = [
  {
    title: 'Fundamentos de programación', objective: 'Aprender a programar.',
    result: 'Comprender la lógica de programación y construir pequeños programas.',
    weeks: [
      ['Variables y tipos de datos', 'Operadores', 'Ejercicios de variables y operadores'],
      ['Condicionales', 'Ciclos', 'Ejercicios de lógica'],
      ['Funciones', 'Arrays y objetos', 'Crear gestor de tareas en consola'],
      ['Promesas y async/await', 'Módulos JavaScript', 'Consumir una API pública'],
    ],
  },
  {
    title: 'TypeScript y frontend', objective: 'Construir interfaces.',
    result: 'Construir interfaces web interactivas y adaptables.',
    weeks: [
      ['Tipos e interfaces TypeScript', 'Funciones tipadas', 'Convertir gestor a TypeScript'],
      ['HTML semántico', 'CSS básico', 'Crear página personal'],
      ['Flexbox y Grid', 'Responsive Design', 'Adaptar página a móvil'],
      ['React y componentes', 'Props y estado', 'Crear dashboard de Lillo Life'],
    ],
  },
  {
    title: 'Backend y bases de datos', objective: 'Desarrollar aplicaciones completas.',
    result: 'Aplicación conectada a una base de datos.',
    weeks: [
      ['React Hooks', 'Eventos y formularios', 'Dashboard interactivo'],
      ['HTTP y JSON', 'APIs REST', 'Crear API sencilla'],
      ['SQL y tablas', 'Consultas y relaciones', 'Base de datos PostgreSQL'],
      ['Supabase', 'Autenticación', 'Integrar usuarios y datos'],
    ],
  },
  {
    title: 'Full-stack e infraestructura', objective: 'Publicar tu aplicación.',
    result: 'Tener tu primera aplicación online.',
    weeks: [
      ['Next.js', 'Rutas y estructura', 'Integrar frontend y backend'],
      ['CRUD completo', 'Validaciones', 'Terminar funcionalidades'],
      ['Git y ramas', 'GitHub', 'Versionar Lillo Life'],
      ['Vercel', 'Variables de entorno', 'Publicar Lillo Life'],
    ],
  },
  {
    title: 'Inteligencia artificial y automatización', objective: 'Desarrollar soluciones comerciales.',
    result: 'Una automatización funcional con IA y servicios externos.',
    weeks: [
      ['APIs de IA', 'Tokens y prompts', 'Integrar IA a una aplicación'],
      ['Manejo de errores', 'Respuestas estructuradas', 'Crear función inteligente'],
      ['n8n y nodos', 'Triggers', 'Automatizar formularios'],
      ['Webhooks', 'Integración de servicios', 'Automatización completa'],
    ],
  },
  {
    title: 'Profesionalización y negocio', objective: 'Comenzar a monetizar.',
    result: 'Portafolio profesional, oferta comercial y primeros contactos.',
    weeks: [
      ['RAG y embeddings', 'Búsqueda documental', 'Asistente documental'],
      ['Testing', 'Debugging', 'Pruebas de proyectos'],
      ['Seguridad web', 'Linux y Docker', 'Revisar seguridad y contenerizar'],
      ['Documentación', 'Portafolio y CV', 'Preparar proyectos'],
      ['Investigación de mercado', 'Detectar problemas', 'Investigar 20 negocios'],
      ['Pricing', 'Ventas B2B', 'Crear propuesta comercial'],
    ],
  },
]

export const softwareProgramId = 'academy-software-v1'
export const drivingProgramId = 'academy-driving-v1'
export const softwareTitle = 'Desarrollo de Software, IA y Emprendimiento'
export const drivingTitle = 'Conducción'

function node(id: string, parentId: string | null, kind: StudyNode['kind'], title: string, options: Partial<StudyNode> = {}): StudyNode {
  return { id, parentId, kind, title, description: '', notes: '', resources: '', date: '', time: '',
    minutes: 0, xp: 0, archived: false, ...options }
}

export function softwareCurriculum(start: string) {
  const nodes = [node(softwareProgramId, null, 'program', softwareTitle, {
    description: 'Desarrollar competencias técnicas y comerciales para conseguir oportunidades laborales y generar ingresos independientes.',
  })]
  let index = 0
  for (const [monthIndex, month] of curriculum.entries()) {
    const monthId = `${softwareProgramId}-m${monthIndex + 1}`
    nodes.push(node(monthId, softwareProgramId, 'month', `Mes ${monthIndex + 1} · ${month.title}`, {
      description: `${month.objective} Resultado: ${month.result}`,
    }))
    for (const topics of month.weeks) {
      const monday = addDays(parseDate(start), index * 7)
      const weekId = `${softwareProgramId}-w${++index}`
      nodes.push(node(weekId, monthId, 'week', `Semana ${index}`, { date: dateKey(monday) }))
      const slots = [{ day: 0, minutes: 45 }, { day: 3, minutes: 45 }, { day: 6, minutes: 150 }]
      for (const [sessionIndex, slot] of slots.entries()) {
        const sessionId = `${weekId}-s${sessionIndex + 1}`
        const topic = topics[sessionIndex]
        nodes.push(node(sessionId, weekId, 'session', topic, {
          date: dateKey(addDays(monday, slot.day)), minutes: slot.minutes,
          description: sessionIndex === 2
            ? '30 min de repaso, 60 min de ejercicios, 45 min de proyecto y 15 min de documentación. Puedes hacer pausas entre bloques.'
            : 'Bloque de programación de 45 minutos. Ajusta la fecha y toma pausas según necesites.',
        }))
        nodes.push(node(`${sessionId}-topic`, sessionId, 'topic', topic))
        if (sessionIndex === 2) {
          nodes.push(node(`${sessionId}-exercise`, sessionId, 'exercise', `Ejercicios de aplicación · ${topics[0]} y ${topics[1]}`, {
            description: 'Resuelve ejercicios de los temas de la semana y registra los puntos que necesiten repaso.',
          }))
          nodes.push(node(`${sessionId}-project`, sessionId, 'assignment', topic, {
            description: 'Entrega una versión funcional o un resultado documentado y anota qué mejorarías.',
          }))
          nodes.push(node(`${sessionId}-evaluation`, sessionId, 'evaluation', 'Evaluación de la unidad', {
            description: 'Explica los conceptos de la semana, comprueba el resultado práctico y corrige los puntos pendientes.',
          }))
        }
      }
    }
  }
  return nodes
}
