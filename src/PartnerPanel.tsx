import { useEffect, useState } from 'react'
import { cloud } from './cloud'

type PartnerMission = {
  id: string; creator_id: string; creator_label: string; title: string; description: string; due_date: string;
  mode: 'assigned' | 'shared'; priority: string; suggested_xp: number; receiver_status: string; creator_done: boolean; active: boolean
}
type PartnerData = { userId: string; profile?: string; partner?: string; missions: PartnerMission[];
  notifications: { id: string; title: string; action: string; message?: string }[] }
const labels: Record<string, string> = { pending: 'Pendiente', accepted: 'Aceptada', rejected: 'Rechazada', completed: 'Completada',
  assigned: 'Asignada', shared: 'Compartida', comment: 'Comentario', low: 'Baja', normal: 'Normal', high: 'Alta' }

export default function PartnerPanel({ today }: { today: string }) {
  const [account, setAccount] = useState<string | null>(null)
  const [data, setData] = useState<PartnerData | null>(null)
  const [invite, setInvite] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!cloud) return
    const { data: { subscription } } = cloud.auth.onAuthStateChange((_, session) => setAccount(session?.user.id ?? null))
    return () => subscription.unsubscribe()
  }, [])
  useEffect(() => {
    setData(null)
    setInvite('')
    if (!cloud || !account) return
    const client = cloud
    let active = true
    const refresh = () => void client.rpc('lillo_partner', { action: 'read' }).then(({ data: result, error }) => {
      if (!active) return
      if (error) setFeedback('El servicio de pareja aún no está disponible en este proyecto.')
      else setData(result as PartnerData)
    })
    refresh()
    const timer = window.setInterval(refresh, 30000)
    return () => { active = false; window.clearInterval(timer) }
  }, [account])

  async function run(action: string, payload: Record<string, unknown> = {}) {
    if (!cloud || busy) return
    setBusy(true)
    setFeedback('')
    try {
      const { data: result, error } = await cloud.rpc('lillo_partner', { action, payload })
      if (error) throw error
      if (action === 'invite') setInvite(result.code)
      else {
        const { data: current, error: readError } = await cloud.rpc('lillo_partner', { action: 'read' })
        if (readError) throw readError
        setData(current as PartnerData)
        if (action === 'accept_invite' || action === 'unlink') setInvite('')
      }
    } catch {
      setFeedback('No se pudo completar la operación. Revisa la invitación o vuelve a cargar las misiones.')
    } finally {
      setBusy(false)
    }
  }

  return <details className="home-section"><summary>Modo pareja</summary>
    {!cloud ? <p>El modo pareja requiere un proyecto Supabase configurado.</p> : !account ?
      <p>Inicia sesión en Datos para vincular una cuenta.</p> : <>
        <p role="status">{feedback}</p>
        {data && <>
          <form className="mission-form" onSubmit={event => {
            event.preventDefault()
            void run('profile', { label: new FormData(event.currentTarget).get('label') })
          }}><label>Nombre visible<input name="label" required maxLength={80} defaultValue={data.profile ?? ''} /></label>
            <button className="button secondary" disabled={busy}>Guardar nombre</button></form>
          {!data.partner ? <>
            <button className="button secondary" disabled={busy} onClick={() => void run('invite')}>Generar invitación</button>
            {invite && <label>Código para compartir<input readOnly value={invite} /></label>}
            <form className="mission-form" onSubmit={event => {
              event.preventDefault()
              void run('accept_invite', { code: String(new FormData(event.currentTarget).get('code')).trim() })
            }}><label>Código de invitación<input name="code" required /></label>
            <button className="button primary" disabled={busy}>Aceptar invitación</button></form>
          </> : <>
            <p>Cuenta vinculada con <strong>{data.partner}</strong></p>
            <details className="study-node"><summary>Desvincular cuentas</summary>
              <button className="button danger" disabled={busy} onClick={() => void run('unlink')}>Confirmar desvinculación</button></details>
            <form className="mission-form" onSubmit={event => {
              event.preventDefault()
              void run('create', Object.fromEntries(new FormData(event.currentTarget)))
            }}>
              <label>Título<input name="title" required maxLength={120} /></label>
              <label>Descripción<textarea name="description" maxLength={1000} /></label>
              <label>Tipo<select name="mode"><option value="assigned">Asignada a mi pareja</option><option value="shared">Compartida</option></select></label>
              <label>Fecha de vencimiento<input name="due" type="date" required defaultValue={today} /></label>
              <label>Prioridad<select name="priority"><option value="normal">Normal</option><option value="low">Baja</option><option value="high">Alta</option></select></label>
              <label>XP sugerido<input name="xp" type="number" min="0" max="10000" required defaultValue={0} /></label>
              <button className="button primary" disabled={busy}>Crear misión de pareja</button>
            </form>
          </>}
          <div className="section-heading"><h3>Misiones de pareja</h3><button className="button secondary" disabled={busy} onClick={() => void run('read')}>Actualizar</button></div>
          <div className="mission-list">{data.missions.map(mission => {
            const creator = mission.creator_id === data.userId
            const myStatus = creator ? (mission.creator_done ? 'completed' : 'pending') : mission.receiver_status
            return <article key={mission.id} className="mission">
              <h4>{mission.title}</h4><p>{mission.description}</p>
              <p>{mission.creator_label} · {mission.due_date} · {labels[mission.priority]} · {mission.suggested_xp} XP sugerido</p>
              <p>{mission.mode === 'shared' ? `Tu estado: ${labels[myStatus]} · Pareja: ${labels[creator ? mission.receiver_status : mission.creator_done ? 'completed' : 'pending']}` : labels[mission.receiver_status]}</p>
              {mission.active && <div className="actions">
                {!creator && myStatus === 'pending' && <>
                  <button className="button secondary" disabled={busy} onClick={() => void run('accept', { id: mission.id })}>Aceptar</button>
                  <button className="button secondary" disabled={busy} onClick={() => void run('reject', { id: mission.id })}>Rechazar</button>
                </>}
                {((creator && mission.mode === 'shared' && !mission.creator_done) || (!creator && myStatus === 'accepted')) &&
                  <button className="button primary" disabled={busy} onClick={() => void run('complete', { id: mission.id })}>Completar</button>}
                <form className="mission-form" onSubmit={event => {
                  event.preventDefault()
                  void run('comment', { id: mission.id, message: new FormData(event.currentTarget).get('message') })
                }}><label>Comentario<input name="message" required maxLength={500} /></label><button className="button secondary" disabled={busy}>Enviar comentario</button></form>
              </div>}
            </article>
          })}</div>
          <h3>Notificaciones</h3>
          <ul>{data.notifications.map(event => <li key={event.id}>{event.title} · {labels[event.action]}{event.message && ' · ' + event.message}</li>)}</ul>
          <button className="button secondary" onClick={() => {
            const link = document.createElement('a')
            const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
            link.href = url
            link.download = `lillo-pareja-${today}.json`
            link.click()
            window.setTimeout(() => URL.revokeObjectURL(url), 1000)
          }}>Exportar historial de pareja</button>
        </>}
      </>}
  </details>
}
