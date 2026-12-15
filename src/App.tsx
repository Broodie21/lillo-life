import PartnerPanel from "./PartnerPanel"
import HabitsPanel from './HabitsPanel'
import CareTracker from './CareTracker'
import { availableHabits, habitRecord, isCareHabit } from './habits'
import { rememberExperience } from './experience'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ArrowDownToLine, ArrowRight, BookOpen, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight,
  Copy, Database, Dumbbell, History, ListTodo, House, RotateCcw, Sparkles, Target, TreePalm, Trophy, Zap,
} from 'lucide-react'
import {
  addDays, categories, dateKey, dateLabel, datedMissions, id, isOccurrence, missionsFor,
  parseDate, retiredMission, stageXp, templateFor, toggleStage, weekdays, weekKey, weekLabel,
} from './domain'
import type { Activity, Mission, State } from './domain'
import SleepPanel from './SleepPanel'
import { homeGroups, installHomePlan } from './homePlan'
import type { HomeGroup } from './homePlan'
import { activityTypes, defaultSleep, isDailyMovement, isRecovery, isScheduledWalk } from './lifestyle'
import type { MovementType } from './lifestyle'
import Modal from './Modal'
import CloudBackups from './CloudBackups'
import { localRepository, readBackup } from './repository'
import { AcademyView, CalendarView, TaskView } from './PlanningViews'
import { calendarEntries, findRecord, freshRoutine, isArchived, routineImportSchema, systemLabels } from './planning'
import type { CalendarEntry } from './planning'
import { installContent } from './personal'
import WeeklyEditor from './WeeklyEditor'
import { reviseMission, importRoutine, migrateWeeklyTemplate, rememberOriginalRoutine } from './weeklyTemplate'
import './planning.css'

const tabs = [
  { key: 'home', label: 'Home', icon: House },
  { key: 'weekly', label: 'Mi semana', icon: CalendarDays },
  { key: 'tasks', label: 'Tareas', icon: ListTodo },
  { key: 'academy', label: 'Academy', icon: BookOpen },
  { key: 'calendar', label: 'Calendario', icon: CalendarRange },
  { key: 'history', label: 'History', icon: History },
  { key: 'backup', label: 'Datos', icon: Database },
] as const

type Page = typeof tabs[number]['key'] | 'editor'
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
const categoryIcons = { movement: Dumbbell, focus: Target, wellness: Sparkles, habit: Check, relationship: Sparkles, errands: ListTodo, leisure: Sparkles, development: Target, recovery: Sparkles, care: Check }
const emptyState: State = { version: 1, weeks: {}, activity: [] }
const levelSize = 250

function scheduleLabel(mission: Mission) {
  return weekdays.filter((_, index) => mission.weekdays?.includes(index)).join(', ')
}

function currentPage(): Page {
  if (location.hash === '#editor') return 'editor'
  return tabs.find(tab => '#' + tab.key === location.hash)?.key ?? 'home'
}

function useToday() {
  const [today, setToday] = useState(() => dateKey(new Date()))
  useEffect(() => {
    const update = () => setToday(dateKey(new Date()))
    const timer = window.setInterval(update, 30_000)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [])
  return today
}

export default function App() {
  const today = useToday()
  const currentWeek = weekKey(parseDate(today))
  const [chosenWeek, setChosenWeek] = useState<string | null>(null)
  const [chosenDay, setChosenDay] = useState<string | null>(null)
  const week = chosenWeek ?? currentWeek
  const day = chosenDay && weekKey(parseDate(chosenDay)) === week
    ? chosenDay
    : week === currentWeek ? today : week
  const [page, setPage] = useState(currentPage)
  const [state, setState] = useState<State | null>(null)
  const latest = useRef<State | null>(null)
  const saves = useRef(Promise.resolve())
  const [storageError, setStorageError] = useState('')
  const [notice, setNotice] = useState('')
  const [homeMission, setHomeMission] = useState<'habit' | 'side' | null>(null)
  const [missionPassed, setMissionPassed] = useState(false)
  const [missionSound, setMissionSound] = useState(() => localStorage.getItem('lillo-life:mission-sound') === 'true')
  const [calendarScale, setCalendarScale] = useState<'week' | 'month'>('week')
  const [historyFrom, setHistoryFrom] = useState('')
  const [historyTo, setHistoryTo] = useState('')
  const [historyCategory, setHistoryCategory] = useState('')
  const [homeEntry, setHomeEntry] = useState<CalendarEntry | null>(null)
  const [calendarTarget, setCalendarTarget] = useState<CalendarEntry | null>(null)
  const [editorTarget, setEditorTarget] = useState<{ itemId: string; date: string } | null>(null)
  const [confirmation, setConfirmation] = useState<{ title: string; detail: string; action: () => void } | null>(null)
  const [install, setInstall] = useState<InstallEvent | null>(null)
  const [showInstall, setShowInstall] = useState(false)
  const [standalone, setStandalone] = useState(() => matchMedia('(display-mode: standalone)').matches)

  useEffect(() => {
    localRepository.load().then(saved => {
      const initial = saved ?? emptyState
      const date = dateKey(new Date())
      const prepared = rememberExperience(null, installHomePlan(rememberOriginalRoutine(migrateWeeklyTemplate(installContent(initial, date), date), date), date))
      latest.current = prepared
      setState(prepared)
      if (initial !== prepared) {
        saves.current = localRepository.save(prepared).catch(() => setStorageError('No se pudo guardar el plan inicial.'))
      }
    }).catch(() => setStorageError('No se pudieron leer los datos locales. Recarga para volver a intentar.'))
    const onHash = () => {
      const targetPage = currentPage()
      setPage(targetPage)
      if (targetPage !== 'home') { setHomeEntry(null); setHomeMission(null) }
      if (targetPage !== 'editor') setEditorTarget(null)
      if (targetPage !== 'tasks' && targetPage !== 'academy') setCalendarTarget(null)
    }
    const onInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstall(event as InstallEvent)
    }
    const onInstalled = () => {
      setInstall(null)
      setStandalone(true)
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('beforeinstallprompt', onInstallPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('beforeinstallprompt', onInstallPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timer)
  }, [notice])

  function update(transform: (previous: State) => State) {
    if (!latest.current) return
    const next = rememberExperience(latest.current, transform(latest.current))
    latest.current = next
    setState(next)
    saves.current = saves.current.then(() => localRepository.save(next)).then(() => {
      setStorageError('')
    }).catch(() => setStorageError('No se guardaron los últimos cambios. Revisa el almacenamiento del navegador.'))
  }

  function ask(title: string, detail: string, action: () => void) {
    setConfirmation({ title, detail, action })
  }

  function openCalendarEntry(entry: CalendarEntry) {
    if (entry.system === 'routine' && isScheduledWalk({ id: entry.itemId, title: entry.title })) {
      selectWeek(weekKey(parseDate(entry.date)))
      setChosenDay(entry.date)
      location.hash = 'weekly'
      return
    }
    if (entry.system === 'routine') {
      setEditorTarget({ itemId: entry.itemId, date: entry.date })
      location.hash = 'editor'
      return
    }
    setCalendarTarget(entry)
    location.hash = entry.system === 'task' ? 'tasks' : 'academy'
  }

  function exportData() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(latest.current, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `lillo-life-${today}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function restoreData(file: File) {
    try {
      const incoming = readBackup(await file.text())
      ask('¿Restaurar este respaldo?', 'Se reemplazarán los datos locales actuales por los del archivo. Exporta primero si quieres conservar una copia de los datos actuales.', () => {
        update(() => installHomePlan(rememberOriginalRoutine(migrateWeeklyTemplate(installContent(incoming, today), today), today), today))
        setNotice('Respaldo restaurado.')
      })
    } catch {
      setNotice('El archivo no es un respaldo válido de Lillo Life.')
    }
  }

  async function loadRoutine(file: File) {
    try {
      const data = routineImportSchema.parse(JSON.parse(await file.text()))
      update(previous => importRoutine(previous, today, data))
      setNotice('Rutina importada sin reemplazar tu progreso.')
    } catch {
      setNotice('El archivo no tiene un formato de rutina válido.')
    }
  }

  function selectWeek(key: string) {
    setChosenWeek(key === currentWeek ? null : key)
    setChosenDay(key === currentWeek ? null : key)
  }

  function openWeekly() {
    selectWeek(currentWeek)
    location.hash = 'weekly'
  }

  async function installApp() {
    if (!install) {
      setShowInstall(true)
      return
    }
    try {
      await install.prompt()
      await install.userChoice
    } catch {
      setShowInstall(true)
    } finally {
      setInstall(null)
    }
  }

  if (!state) return <main className="boot" role={storageError ? 'alert' : 'status'}>{storageError || 'Cargando Lillo Life…'}</main>

  const records = state.records ?? []
  const awards = Object.values(state.xpLedger ?? {})
  const xp = awards.reduce((sum, event) => sum + event.points, 0)
  const level = Math.floor(xp / levelSize) + 1
  const todayMissions = datedMissions(state, today)
  const plan = templateFor(state, dateKey(addDays(parseDate(week), 6)), missionsFor(state, week))
  const routine = state.routine ?? freshRoutine()
  const weeklyMissions = datedMissions(state, week, true, day)
  const dayMissions = datedMissions(state, day)
  const countedToday = todayMissions.filter(mission => !mission.optional && mission.category !== 'leisure' && !isScheduledWalk(mission))
  const completedToday = countedToday.filter(mission => mission.stages.every(stage =>
    state.activity.some(entry => isOccurrence(entry, mission, currentWeek, today) && entry.stageId === stage.id)))
  const todaysHabits = todayMissions.filter(mission => mission.category === 'habit' && !isCareHabit(mission))
  const weekXp = awards.reduce((sum, event) => sum + (weekKey(parseDate(event.date)) === currentWeek ? event.points : 0), 0)
  const history = [...state.activity, ...state.archivedActivity ?? [], ...records].filter(entry => {
    const date = 'system' in entry ? entry.date : entry.period
    const category = 'system' in entry
      ? (entry.system === 'academy' && (entry.programId === 'academy-driving-v1' || entry.itemId.startsWith('academy-driving-')) ? 'driving' : entry.system)
      : isCareHabit({ id: entry.missionId, title: entry.title }) ? 'care' : entry.category ?? 'focus'
    return (!historyFrom || date >= historyFrom) && (!historyTo || date <= historyTo) &&
      (!historyCategory || historyCategory === category)
  }).sort((first, second) => second.at.localeCompare(first.at))
  const todayAgenda = calendarEntries(state, currentWeek).filter(entry => entry.date === today && entry.system !== 'routine')
  const selectedAgenda = calendarEntries(state, week).filter(entry => entry.date === day && entry.system !== 'routine')
  const studyNodes = state.academy ?? []
  const pendingStudy = studyNodes.filter(node => node.kind === 'session' && !node.date && !isArchived(studyNodes, node) &&
    !findRecord(state, 'academy', node.id, 'session'))
  const weekDays = Array.from({ length: 7 }, (_, index) => dateKey(addDays(parseDate(week), index)))
  const dayHabits = dayMissions.filter(mission => mission.category === 'habit' && !isCareHabit(mission))
  const habitDates = weekDays.flatMap(date => datedMissions(state, date).filter(mission => mission.category === 'habit' && !isCareHabit(mission))
    .map(mission => ({ mission, date })))
  const habitTotal = habitDates.length
  const habitProgress = new Map<string, number>()
  for (const { mission, date } of habitDates) {
    if (mission.stages.every(stage => state.activity.some(entry =>
      isOccurrence(entry, mission, week, date) && entry.stageId === stage.id))) {
      habitProgress.set(mission.id, (habitProgress.get(mission.id) ?? 0) + 1)
    }
  }
  const habitDone = [...habitProgress.values()].reduce((sum, count) => sum + count, 0)

  const homeWeekMissions = datedMissions(state, currentWeek, true, today)
  const sleepLogged = Boolean(state.sleep?.logs[today])
  const homeWeekDates = Array.from({ length: 7 }, (_, index) => dateKey(addDays(parseDate(currentWeek), index)))
  const homeHabits = availableHabits(state, today)
  const homeHabitOccurrences = homeWeekDates.flatMap(date => homeHabits.map(habit => ({ date, status: habitRecord(state, habit, date).status })))
  const homeHabitTotal = homeHabitOccurrences.filter(entry => entry.status !== 'unplanned' && entry.status !== 'rest').length
  const homeHabitDone = homeHabitOccurrences.filter(entry => entry.status === 'done').length
  const homeHabitToday = homeHabitOccurrences.filter(entry => entry.date === today)
  const nextHomeWeek = dateKey(addDays(parseDate(currentWeek), 7))
  const upcoming = [...calendarEntries(state, currentWeek), ...calendarEntries(state, nextHomeWeek)]
    .filter(entry => entry.date > today && !entry.done && (entry.system !== 'routine' ||
      datedMissions(state, entry.date).some(mission => mission.id === entry.itemId && mission.frequency === 'scheduled'))).slice(0, 8)

  function homeGroup(category: string, mission?: Mission): HomeGroup {
    if (category === 'movement' && !(mission && isRecovery(mission))) return 'fitness'
    if (category === 'leisure') return 'leisure'
    if (['wellness', 'recovery'].includes(category) || (mission && isRecovery(mission))) return 'recovery'
    return 'development'
  }

  function homeEntries(entries: CalendarEntry[], showDate = false) {
    return entries.map(entry => <button key={entry.key} className={`calendar-entry source-${entry.system}`}
      onClick={() => entry.system === 'routine' ? openCalendarEntry(entry) : setHomeEntry(entry)}>
      <span><strong>{entry.title}</strong><small>{[
        showDate ? dateLabel(parseDate(entry.date), { weekday: 'short', day: 'numeric', month: 'short' }) : '',
        entry.time, entry.minutes ? `${entry.minutes} min` : '', entry.category === 'driving' ? 'Conducción' : systemLabels[entry.system],
      ].filter(Boolean).join(' · ')}</small></span><span className="entry-status">{entry.done ? 'Completada' : 'Pendiente'}</span>
    </button>)
  }

  function renderAgenda(entries: CalendarEntry[], title: string) {
    return entries.length > 0 && <section className="calendar-day"><h2>{title}</h2>{entries.map(entry =>
      <button key={entry.key} className={`calendar-entry source-${entry.system}`} onClick={() => openCalendarEntry(entry)}>
        <span><strong>{entry.title}</strong><small>{entry.time && entry.time + ' · '}{entry.minutes ? entry.minutes + ' min · ' : ''}{entry.category === 'driving' ? 'Conducción' : systemLabels[entry.system]}</small></span>
        <span className="entry-status">{entry.done ? 'Completada' : 'Pendiente'}</span>
      </button>)}</section>
  }
  const nextWeek = weekKey(addDays(parseDate(week), 7))

  function renderMissions(missions: Mission[], key: string, period: string, showHabitProgress = false) {
    return missions.length ? <div className="mission-list">{missions.map(mission => {
      if (isScheduledWalk(mission)) return <article className="mission linked-activity" key={mission.id + period}>
        <h3>{mission.title}</h3><p>{[mission.time, '25–30 min', 'Registra la caminata en MOVIMIENTO DIARIO'].filter(Boolean).join(' · ')}</p>
      </article>
      const movement = isDailyMovement(mission)
      const countedWalk = movement && state!.activity.some(entry => entry.period === period &&
        isScheduledWalk({ id: entry.missionId, title: entry.title }) && entry.xp > 0)
      return <MissionCard key={mission.id + period} mission={mission} habitDays={showHabitProgress ? (habitProgress.get(mission.id) ?? 0) : undefined}
        activity={state!.activity.filter(entry => isOccurrence(entry, mission, key, period))}
        movementType={movement ? state!.movementTypes?.[period] ?? '' : undefined} countedWalk={countedWalk}
        onMovementType={type => update(previous => ({ ...previous, movementTypes: { ...previous.movementTypes, [period]: type } }))}
        onToggle={(stage, index) => {
          const current = latest.current
          if (!current) return
          const next = toggleStage(current, mission, stage, index, key, period)
          if (!current.activity.some(entry => isOccurrence(entry, mission, key, period) && entry.stageId === stage.id) &&
            mission.stages.every(item => next.activity.some(entry => isOccurrence(entry, mission, key, period) && entry.stageId === item.id))) {
            setMissionPassed(true)
            window.setTimeout(() => setMissionPassed(false), 2200)
            if (missionSound && typeof AudioContext !== 'undefined') {
              const audio = new AudioContext()
              const oscillator = audio.createOscillator()
              const gain = audio.createGain()
              oscillator.frequency.setValueAtTime(523, audio.currentTime)
              oscillator.frequency.setValueAtTime(784, audio.currentTime + 0.12)
              gain.gain.setValueAtTime(0.08, audio.currentTime)
              gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.35)
              oscillator.connect(gain).connect(audio.destination)
              oscillator.start()
              oscillator.stop(audio.currentTime + 0.35)
              oscillator.onended = () => { void audio.close() }
            }
          }
          update(() => next)
        }} />
    })}</div> : <Empty text="Todavía no hay misiones en este plan." action={<a className="button secondary" href="#editor">Editar semana <ArrowRight size={16} /></a>} />
  }

  function sleepPanel(date: string) {
    return <SleepPanel key={date} data={state?.sleep} day={date}
      onSchedule={schedule => update(previous => ({ ...previous,
        sleep: { schedule, logs: previous.sleep?.logs ?? {} },
      }))}
      onRecord={record => update(previous => ({ ...previous, sleep: {
        schedule: previous.sleep?.schedule ?? defaultSleep,
        logs: { ...previous.sleep?.logs, [date]: record },
      } }))} />
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <a href="#home" className="brand"><span className="brand-icon"><TreePalm size={24} /></span><span>LILLO <em>LIFE</em><small>MISSION TRACKER</small></span></a>
        <nav aria-label="Navegación principal">
          {tabs.map(({ key, label, icon: Icon }) => <a key={key} href={`#${key}`} aria-current={page === key || (page === 'editor' && key === 'weekly') ? 'page' : undefined}><Icon size={19} /><span>{label}</span></a>)}
        </nav>
        <div className="sidebar-bottom">
          {!standalone && <button className="install" onClick={installApp}><ArrowDownToLine size={17} /> Instalar app</button>}
          <span className="local"><i /> Guardado local</span>
        </div>
      </aside>
      <main className="workspace">
        <header className="topbar">
          <span className="top-date"><CalendarDays size={16} />{dateLabel(parseDate(today), { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          <span className="level-chip"><Zap size={15} /> Nivel {level}</span>
          {!standalone && <button className="icon-button mobile-install" onClick={installApp} aria-label="Instalar app"><ArrowDownToLine size={18} /></button>}
        </header>
        {storageError && <p role="alert" className="error">{storageError}</p>}
        {page === 'home' && <>
          <section className="hero">
            <div className="hero-art" aria-hidden="true">
              <div className="sun" /><div className="horizon" />
              <TreePalm className="palm one" strokeWidth={1.2} /><TreePalm className="palm two" strokeWidth={1.2} />
            </div>
            <div className="hero-content">
              <span className="hero-label"><Sparkles size={15} /> TU TABLERO PERSONAL</span>
              <h1>Lillo <em>Life</em></h1>
              <p>Completa misiones, gana XP y sube de nivel.</p>
              <button className="button primary" onClick={openWeekly}>Ver mi semana <ArrowRight size={17} /></button>
            </div>
          </section>
          <details className="home-section" open><summary>Hábitos diarios</summary>
            <p className="editor-note">{homeHabitToday.filter(entry => entry.status === 'done').length} de {homeHabitToday.filter(entry => entry.status !== 'unplanned' && entry.status !== 'rest').length} hoy · {homeHabitDone} de {homeHabitTotal} esta semana</p>
            <HabitsPanel state={state} today={today} update={update} compact />
            {todaysHabits.length > 0 && <details className="study-node"><summary>Misiones de hábitos con XP</summary>
              {renderMissions(todaysHabits, currentWeek, today)}</details>}
            <button className="button secondary home-add-habit" onClick={() => setHomeMission('habit')}>Nuevo hábito</button>
            <div className="home-sleep"><h3>Sleep Protocol · {sleepLogged ? 'Registrado' : 'Pendiente'}</h3>{sleepPanel(today)}</div>
          </details>
          <details className="home-section" open><summary>Misiones secundarias de la semana</summary>
            {homeWeekMissions.length > 0
              ? renderMissions(homeWeekMissions.map(mission => ({ ...mission, optional: true })), currentWeek, currentWeek)
              : <p className="editor-note">Aún no tienes misiones secundarias.</p>}
            <button className="button secondary home-add-habit" onClick={() => setHomeMission('side')}>Nueva misión secundaria</button>
          </details>
          <details className="home-section" open><summary>Actividades de hoy</summary>
            <TaskView state={state} today={today} dashboard target={homeEntry?.system === 'task' ? homeEntry : null}
              update={update} notify={setNotice} ask={ask} clear={() => setHomeEntry(null)} />
            {(Object.keys(homeGroups) as HomeGroup[]).map(group => {
              const activities = todayMissions.filter(mission => !['habit', 'care'].includes(mission.category) && homeGroup(mission.category, mission) === group)
              const agenda = todayAgenda.filter(entry => homeGroup(entry.category) === group)
              return <section className="home-group" key={group}>
                <h3>{state.homeLabels?.[group] ?? homeGroups[group]}</h3>
                {activities.length > 0 && renderMissions(activities.sort((first, second) =>
                  Number(isDailyMovement(second)) - Number(isDailyMovement(first))), currentWeek, today)}
                {homeEntries(agenda)}
                {!activities.length && !agenda.length && <p className="editor-note">Sin actividades para hoy.</p>}
              </section>
            })}
            <details className="study-node"><summary>Editar nombres de categorías</summary>
              <form className="mission-form" onSubmit={event => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                update(previous => ({ ...previous, homeLabels: Object.fromEntries(Object.keys(homeGroups).map(key =>
                  [key, String(form.get(key) ?? '').trim() || homeGroups[key as HomeGroup]])) }))
                setNotice('Categorías actualizadas.')
              }}>{(Object.keys(homeGroups) as HomeGroup[]).map(key => <label key={key}>{homeGroups[key]}
                <input name={key} maxLength={55} defaultValue={state.homeLabels?.[key] ?? homeGroups[key]} /></label>)}
                <button className="button secondary">Guardar categorías</button>
              </form>
            </details>
          </details>
          <details className="home-section" open><summary>Cuidado diario</summary>
            <CareTracker state={state} today={today} update={update} />
          </details>
          <details className="home-section" open>
            <summary>Progreso de hoy y XP</summary>
            <div className="stats grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label="Tu progreso">
              <Stat icon={<Zap size={20} />} tone="pink" label="XP TOTAL" value={xp} detail={`${levelSize - xp % levelSize} XP para el nivel ${level + 1}`} />
              <Stat icon={<Target size={20} />} tone="blue" label="PROGRESO DE HOY"
                value={`${completedToday.length + Number(sleepLogged) + todayAgenda.filter(entry => entry.done).length} / ${countedToday.length + 1 + todayAgenda.length}`} detail="Actividades registradas" />
              <Stat icon={<Trophy size={20} />} tone="purple" label="XP DE LA SEMANA" value={weekXp} detail={weekLabel(currentWeek)} />
            </div>
          </details>
          <details className="home-section"><summary>Próximas actividades</summary>
            {upcoming.length ? homeEntries(upcoming, true) : <p className="editor-note">No hay actividades próximas con hora o fecha.</p>}
            <a className="text-link" href="#calendar">Ver calendario</a>
          </details>
          {homeEntry?.system === 'academy' && <AcademyView key={homeEntry.key} dialogOnly state={state} today={today} target={homeEntry}
            update={update} ask={ask} notify={setNotice} clear={() => setHomeEntry(null)} />}
        </>}
        {page === 'weekly' && <>
          <div className="page-heading editor-heading"><div><h1>Mi semana</h1><p>Consulta el plan y registra tu avance.</p></div>
            <button className="button primary" onClick={() => { location.hash = 'editor' }}>Editar semana</button></div>
          <WeekPicker week={week} select={selectWeek} />
          <div className="week-days" aria-label="Días de la semana">
            {Array.from({ length: 7 }, (_, index) => addDays(parseDate(week), index)).map(date => {
              const key = dateKey(date)
              return <button key={key} aria-pressed={day === key} onClick={() => setChosenDay(key)}><span>{dateLabel(date, { weekday: 'short' })}</span><strong>{date.getDate()}</strong></button>
            })}
          </div>
          <section><div className="section-heading"><div><h2>Misiones semanales</h2><p>Progreso compartido durante toda la semana.</p></div></div>
            {renderMissions(weeklyMissions, week, week)}
          </section>
          <section><div className="section-heading"><h2>Misiones del día · {dateLabel(parseDate(day), { weekday: 'long', day: 'numeric' })}</h2></div>
            {routine.dayLabels?.[weekDays.indexOf(day)] && <p className="schedule-label">{routine.dayLabels[weekDays.indexOf(day)]}</p>}
            {renderMissions(dayMissions.filter(mission => mission.category !== 'habit' && mission.category !== 'leisure')
              .sort((first, second) => Number(isDailyMovement(second)) - Number(isDailyMovement(first))), week, day)}
          </section>
          {dayHabits.length > 0 && <section aria-labelledby="weekly-habits">
            <div className="section-heading"><div><h2 id="weekly-habits">Hábitos</h2>
              <p>{habitDone} de {habitTotal} hábitos completados esta semana</p></div></div>
            <div className="progress-line"><progress aria-label="Hábitos completados esta semana" value={habitDone} max={habitTotal} /></div>
            {renderMissions(dayHabits, week, day, true)}
          </section>}
          {renderAgenda(selectedAgenda.filter(entry => entry.category !== 'leisure'), 'Agenda del día')}
          {dayMissions.some(mission => mission.category === 'leisure') && <section>
            <div className="section-heading"><h2>Gaming &amp; Free Time</h2></div>
            {renderMissions(dayMissions.filter(mission => mission.category === 'leisure'), week, day)}
          </section>}
          {renderAgenda(selectedAgenda.filter(entry => entry.category === 'leisure'), 'Ocio con fecha')}
          <section><div className="section-heading"><h2>Sueño y recuperación</h2></div>{sleepPanel(day)}</section>
          {pendingStudy.length > 0 && <details className="study-node"><summary>Sesiones de Academy sin fecha</summary>
            <div className="mission-list">{pendingStudy.map(node => <button className="calendar-entry source-academy" key={node.id}
              onClick={() => openCalendarEntry({
                key: node.id, itemId: node.id, title: node.title, date: day, time: node.time,
                minutes: node.minutes, category: 'study', system: 'academy', done: false,
              })}>{node.title} · Agendar</button>)}</div>
          </details>}
          <div className="actions">
            <button className="button secondary" onClick={() => {
              if (Object.hasOwn(routine.overrides, nextWeek) || Object.hasOwn(state.weeks, nextWeek) || state.activity.some(entry => entry.week === nextWeek)) {
                setNotice('La semana siguiente ya tiene un plan propio o progreso registrado.')
                return
              }
              update(previous => ({ ...previous, routine: { ...(previous.routine ?? freshRoutine()),
                overrides: { ...previous.routine?.overrides, [nextWeek]: structuredClone(plan) },
              } }))
              selectWeek(nextWeek)
              setNotice('Semana duplicada. Las misiones comienzan desde cero.')
            }}><Copy size={16} /> Duplicar a la próxima semana</button>
            <button className="button danger" onClick={() => setConfirmation({
              title: '¿Reiniciar el progreso de esta semana?',
              detail: 'Se reiniciarán las etapas visibles de la rutina para esta semana. El historial y el XP ganado se conservarán.',
              action: () => {
                update(previous => {
                  const keep = previous.activity.filter(entry => entry.week !== week || entry.category === 'habit' || entry.category === 'care' ||
                    isCareHabit({ id: entry.missionId, title: entry.title }) ||
                    retiredMission({ id: entry.missionId, title: entry.title }) || habitDates.some(({ mission }) => mission.id === entry.missionId))
                  const keptIds = new Set(keep.map(entry => entry.id))
                  return { ...previous, activity: keep,
                    archivedActivity: [...(previous.archivedActivity ?? []), ...previous.activity.filter(entry => !keptIds.has(entry.id))] }
                })
                setNotice('Progreso de la semana reiniciado.')
              },
            })}><RotateCcw size={16} /> Reiniciar progreso</button>
          </div>
        </>}
        {page === 'editor' && <WeeklyEditor key={editorTarget ? editorTarget.itemId + editorTarget.date : 'weekly-template'}
          state={state} today={today} calendarWeek={week} target={editorTarget} clear={() => setEditorTarget(null)} update={update} notify={setNotice} />}
        {page === 'tasks' && <TaskView state={state} today={today} target={calendarTarget} update={update} notify={setNotice} clear={() => setCalendarTarget(null)} />}
        {page === 'academy' && <AcademyView state={state} today={today} target={calendarTarget} update={update} ask={ask} notify={setNotice} clear={() => setCalendarTarget(null)} />}
        {page === 'calendar' && <>
          <div className="page-heading"><h1>Calendario</h1></div>
          <div className="actions"><button className="button secondary" aria-pressed={calendarScale === 'week'} onClick={() => setCalendarScale('week')}>Semana</button>
            <button className="button secondary" aria-pressed={calendarScale === 'month'} onClick={() => setCalendarScale('month')}>Mes</button></div>
          {calendarScale === 'week' ? <>
            <WeekPicker week={week} select={selectWeek} />
            <CalendarView state={state} week={week} open={openCalendarEntry} />
          </> : <MonthCalendar state={state} today={today} update={update} open={openCalendarEntry} />}
          <details className="study-node"><summary>Calendario de hábitos</summary><HabitsPanel state={state} today={today} update={update} /></details>
        </>}
        {page === 'backup' && <>
          <div className="page-heading"><h1>Datos</h1><p>Guarda o restaura tus planes, historial y XP en un archivo JSON.</p></div>
          <div className="actions"><button className="button primary" onClick={exportData}><ArrowDownToLine size={17} /> Exportar JSON</button>
            <label className="button secondary file-button">Restaurar JSON<input type="file" accept=".json,application/json" onChange={event => {
              const file = event.target.files?.[0]
              if (file) void restoreData(file)
              event.target.value = ''
            }} /></label>
          </div>
          <div className="actions"><label className="button secondary file-button">Importar rutina personal
            <input aria-label="Importar rutina personal" type="file" accept=".json,application/json" onChange={event => {
              const file = event.target.files?.[0]
              if (file) void loadRoutine(file)
              event.target.value = ''
            }} /></label></div>
          <label className="stage"><input type="checkbox" checked={missionSound} onChange={event => {
            setMissionSound(event.target.checked)
            localStorage.setItem('lillo-life:mission-sound', String(event.target.checked))
          }} /> Sonido de misión completada</label>
          <PartnerPanel today={today} />
          <CloudBackups getState={() => latest.current ?? state} confirm={ask}
            restore={incoming => update(() => installHomePlan(rememberOriginalRoutine(migrateWeeklyTemplate(installContent(incoming, today), today), today), today))} />
        </>}
        {page === 'history' && <>
          <div className="page-heading"><h1>History</h1><p>Consulta las etapas completadas y el XP ganado.</p></div>
          <div className="filters">
            <label>Desde<input type="date" value={historyFrom} onChange={event => setHistoryFrom(event.target.value)} /></label>
            <label>Hasta<input type="date" value={historyTo} onChange={event => setHistoryTo(event.target.value)} /></label>
            <label>Categoría<select value={historyCategory} onChange={event => setHistoryCategory(event.target.value)}>
              <option value="">Todas</option>{Object.entries({ ...categories, academy: 'Academy', driving: 'Conducción', task: 'Tareas' }).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
          </div>
          <details className="study-node"><summary>Historial de hábitos y rachas</summary><HabitsPanel state={state} today={today} update={update} /></details>
          <details className="study-node"><summary>Registro de XP acumulado</summary>
            <ul>{[...awards].sort((a, b) => b.date.localeCompare(a.date)).map((award, index) =>
              <li key={index}>{award.date} · {award.title} · +{award.points} XP</li>)}</ul>
          </details>
          {history.length ? <ol className="activity-list">{history.map(entry => (
            <li className="mission editor-row" key={entry.id}><span className="mission-icon wellness"><Check size={20} /></span>
              <div className="mission-copy"><h3>{entry.title}</h3><p>{'system' in entry
                ? `${systemLabels[entry.system]} · ${entry.date}${entry.minutes ? ` · ${entry.minutes} min` : ''}`
                : `${entry.stage} · ${entry.frequency === 'weekly' ? weekLabel(entry.week) : dateLabel(parseDate(entry.period), { day: 'numeric', month: 'short', year: 'numeric' })}`}</p>
                {'system' in entry && entry.topics?.length ? <p>{entry.topics.join(' · ')}</p> : null}
                {'system' in entry && entry.notes && <p className="preserve-lines">{entry.notes}</p>}</div>
              {entry.xp > 0 && <span className="xp">+{entry.xp} XP</span>}
            </li>
          ))}</ol> : <Empty text="Tus actividades completadas aparecerán aquí." action={<a className="button secondary" href="#home">Ver misiones <ArrowRight size={16} /></a>} />}
        </>}
      </main>
      {missionPassed && <div className="mission-passed" role="status">MISSION PASSED</div>}
      {homeMission && <Modal title={homeMission === 'habit' ? 'Nuevo hábito' : 'Nueva misión secundaria'} onClose={() => setHomeMission(null)}>
        <form className="mission-form" onSubmit={event => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          const title = String(values.get('title') ?? '').trim()
          if (!title) return
          const key = id()
          const habit = homeMission === 'habit'
          const mission: Mission = {
            id: key, title, description: String(values.get('description') ?? '').trim(),
            category: habit ? 'habit' : 'errands', frequency: habit ? 'daily' : 'weekly',
            stages: [{ id: id(), label: 'Completar' }], optional: true, xp: Number(values.get('xp') ?? 0),
          }
          if (retiredMission(mission)) {
            setNotice('Elige un objetivo concreto para tu misión.')
            return
          }
          update(previous => reviseMission(previous, today, key, mission))
          setHomeMission(null)
          setNotice(habit ? 'Hábito creado.' : 'Misión secundaria creada.')
        }}>
          <label>Nombre<input name="title" maxLength={100} required /></label>
          <label>Descripción<textarea name="description" rows={2} /></label>
          <label>XP opcional<input name="xp" type="number" min="0" max="10000" defaultValue={0} required /></label>
          <button className="button primary">{homeMission === 'habit' ? 'Guardar hábito' : 'Guardar misión'}</button>
        </form>
      </Modal>}
      {confirmation && <Modal title={confirmation.title} onClose={() => setConfirmation(null)}>
        <p>{confirmation.detail}</p>
        <div className="actions"><button className="button secondary" onClick={() => setConfirmation(null)}>Cancelar</button><button className="button danger" onClick={() => {
          confirmation.action()
          setConfirmation(null)
        }}>Confirmar</button></div>
      </Modal>}
      {showInstall && <Modal title="Instalar Lillo Life" onClose={() => setShowInstall(false)}>
        <p>En Android, abre Lillo Life en Chrome desde una dirección HTTPS. En el menú de Chrome, elige «Añadir a pantalla principal» o «Instalar aplicación».</p>
      </Modal>}
      <div aria-live="polite" className={notice ? 'toast' : 'sr-only'}>{notice}</div>
    </div>
  )
}

function WeekPicker({ week, select }: { week: string; select: (week: string) => void }) {
  return <div className="week-picker">
    <button className="icon-button" aria-label="Semana anterior" onClick={() => select(dateKey(addDays(parseDate(week), -7)))}><ChevronLeft size={19} /></button>
    <span><CalendarDays size={17} /> {weekLabel(week)}</span>
    <button className="icon-button" aria-label="Semana siguiente" onClick={() => select(dateKey(addDays(parseDate(week), 7)))}><ChevronRight size={19} /></button>
  </div>
}

function Stat({ icon, tone, label, value, detail }: { icon: ReactNode; tone: string; label: string; value: string | number; detail: string }) {
  return <div className="stat"><span className={`stat-icon ${tone}`}>{icon}</span><div><span className="stat-label">{label}</span><strong>{value}</strong><small>{detail}</small></div></div>
}

function MissionCard({ mission, activity, onToggle, habitDays, movementType, onMovementType, countedWalk }: {
  mission: Mission
  activity: Activity[]
  habitDays?: number
  movementType?: MovementType | ''
  onMovementType: (type: MovementType) => void
  countedWalk?: boolean
  onToggle: (stage: Mission['stages'][number], index: number) => void
}) {
  const completed = new Map(activity.map(entry => [entry.stageId, entry]))
  const count = mission.stages.filter(stage => completed.has(stage.id)).length
  const Icon = categoryIcons[mission.category]
  return <article className="mission">
    <div className="mission-head">
      <span className={`mission-icon ${mission.category}`}><Icon size={21} /></span>
      <div className="mission-copy"><h3>{mission.title}</h3><p>{mission.description || categories[mission.category]}{mission.optional && ' · Opcional'}</p>
        {(mission.time || mission.minutes) && <p>{[mission.time, mission.minutes ? `${mission.minutes} min` : ''].filter(Boolean).join(' · ')}</p>}
        {mission.frequency === 'scheduled' && <p className="schedule-label">{scheduleLabel(mission)} · XP al completar todas las etapas</p>}
        {habitDays !== undefined && <p className="schedule-label">{habitDays} de 7 días esta semana</p>}
      </div>
      {mission.category !== 'leisure' && <span className="xp"><Zap size={13} /> {countedWalk ? 'XP ya registrado' : mission.xp + ' XP'}</span>}
    </div>
    {movementType !== undefined && <label className="activity-type">Tipo de actividad
      <select value={movementType} onChange={event => onMovementType(event.target.value as MovementType)}>
        <option value="" disabled>Elegir actividad</option>
        {Object.entries(activityTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>}
    <div className="progress-line"><progress aria-label={`Etapas de ${mission.title}`} value={count} max={mission.stages.length} /><span>{count}/{mission.stages.length}</span></div>
    <div className="stages">
      {mission.stages.map((stage, index) => <label className="stage" key={stage.id}>
        <input type="checkbox" checked={completed.has(stage.id)}
          disabled={completed.has(stage.id) && (mission.category === 'habit' || completed.get(stage.id)?.category === 'habit')}
          onChange={() => onToggle(stage, index)} />
        <span>{stage.label}</span>{mission.frequency !== 'scheduled' && mission.category !== 'leisure' && !countedWalk && <small>+{completed.get(stage.id)?.xp ?? stageXp(mission, index)} XP</small>}
      </label>)}
    </div>
  </article>
}

function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return <div className="empty"><Target size={26} /><p>{text}</p>{action}</div>
}

function MonthCalendar({ state, today, update, open }: {
  state: State; today: string; update: (change: (state: State) => State) => void; open: (entry: CalendarEntry) => void
}) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const [selected, setSelected] = useState(today)
  const days = Array.from({ length: 31 }, (_, index) => dateKey(addDays(parseDate(month + '-01'), index)))
    .filter(date => date.startsWith(month))
  const entries = calendarEntries(state, weekKey(parseDate(selected))).filter(entry => entry.date === selected)
  return <section>
    <label className="mission-form">Mes<input type="month" value={month} onChange={event => {
      if (!event.target.value) return
      setMonth(event.target.value)
      setSelected(event.target.value + '-01')
    }} /></label>
    <div className="habit-days">{days.map(day => <button key={day} className="button secondary"
      aria-pressed={selected === day} onClick={() => setSelected(day)}>{parseDate(day).getDate()}</button>)}</div>
    <h2>{dateLabel(parseDate(selected), { dateStyle: 'long' })}</h2>
    {entries.length ? entries.map(entry => <button key={entry.key} className={`calendar-entry source-${entry.system}`}
      onClick={() => open(entry)}><span>{entry.title}</span><small>{systemLabels[entry.system]}</small></button>) :
      <p className="editor-note">Sin actividades programadas.</p>}
    {selected <= today && <details className="study-node"><summary>Registros de hábitos para esta fecha</summary>
      <HabitsPanel key={selected} state={state} today={today} initialDate={selected} update={update} compact /></details>}
  </section>
}
