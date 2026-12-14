import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { State } from './domain'
import { cloud, createCloudBackup, listCloudBackups, loadCloudBackup } from './cloud'
import type { CloudBackup } from './cloud'

export default function CloudBackups({ getState, restore, confirm }: {
  getState: () => State
  restore: (state: State) => void
  confirm: (title: string, detail: string, action: () => void) => void
}) {
  const [session, setSession] = useState<Session | null>(null)
  const [email, setEmail] = useState('')
  const [backups, setBackups] = useState<CloudBackup[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!cloud) return
    const { data: { subscription } } = cloud.auth.onAuthStateChange((_event, session) => setSession(session))
    return () => subscription.unsubscribe()
  }, [])
  const userId = session?.user.id
  useEffect(() => {
    if (!userId) {
      setBackups([])
      return
    }
    let current = true
    listCloudBackups().then(items => {
      if (current) setBackups(items)
    }).catch(() => {
      if (current) setMessage('No se pudieron consultar las copias.')
    })
    return () => { current = false }
  }, [userId])

  async function run(action: () => Promise<void>, error: string) {
    setBusy(true)
    setMessage('')
    try {
      await action()
    } catch {
      setMessage(error)
    } finally {
      setBusy(false)
    }
  }

  const client = cloud
  if (!client) return null

  return <section className="study-node">
    <h2>Copias en Supabase</h2>
    {!session ? <form className="mission-form" onSubmit={event => {
      event.preventDefault()
      void run(async () => {
        const { error } = await client.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: false, emailRedirectTo: new URL('/', location.origin).href },
        })
        if (error) throw error
        setMessage('Revisa el correo y abre el enlace en este navegador.')
      }, 'No se pudo enviar el enlace de acceso.')
    }}><label>Correo de acceso<input type="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
      <button className="button secondary" disabled={busy}>Enviar enlace de acceso</button>
    </form> : <>
      <p>Las copias se crean manualmente y se guardan por separado.</p>
      <div className="actions">
        <button className="button primary" disabled={busy} onClick={() => confirm(
          '¿Guardar una copia en Supabase?',
          'Se enviarán tus planes, hábitos e historial a tu cuenta en el proyecto Supabase de Lillo Life.',
          () => void run(async () => {
            await createCloudBackup(getState())
            setBackups(await listCloudBackups())
            setMessage('Copia guardada.')
          }, 'No se pudo confirmar la copia. Actualiza la lista antes de repetir.'),
        )}>Crear copia en Supabase</button>
        <button className="button secondary" disabled={busy} onClick={() => void run(async () => {
          const { error } = await client.auth.signOut({ scope: 'local' })
          if (error) throw error
        }, 'No se pudo cerrar la sesión.')}>Cerrar sesión en Supabase</button>
      </div>
      <ul className="mission-list">{backups.map(backup => <li className="mission editor-row" key={backup.id}>
        <span className="mission-copy">{new Date(backup.created_at).toLocaleString('es-CL')}</span>
        <button className="button secondary" disabled={busy} onClick={() => confirm(
          '¿Restaurar la copia en este navegador?',
          'Se reemplazará el progreso local con la copia elegida. Puedes exportar el progreso actual en JSON antes de restaurar.',
          () => void run(async () => {
            restore(await loadCloudBackup(backup.id))
            setMessage('Copia restaurada en este navegador.')
          }, 'No se pudo restaurar la copia.'),
        )}>Restaurar copia</button>
      </li>)}</ul>
    </>}
    <p role="status">{message}</p>
  </section>
}
