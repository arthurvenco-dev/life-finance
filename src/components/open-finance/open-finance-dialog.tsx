import { useEffect, useState, type FormEvent } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { refreshDB } from '@/data/store'
import { supabase } from '@/lib/supabase'

interface Status {
  configured: boolean
  itemIds: string[]
  lastSyncAt: string | null
  lastError: string | null
}

/** Chama a Edge Function e devolve a mensagem de erro dela, se houver. */
async function call<T>(body: Record<string, unknown>): Promise<{ data?: T; error?: string }> {
  const { data, error } = await supabase.functions.invoke('pluggy-sync', { body })
  if (!error) return { data: data as T }
  const ctx = (error as { context?: unknown }).context
  if (ctx instanceof Response) {
    try {
      const payload = (await ctx.json()) as { error?: string }
      if (payload.error) return { error: payload.error }
    } catch {
      /* resposta sem JSON */
    }
  }
  return { error: 'Não foi possível falar com o servidor. A função pluggy-sync foi publicada?' }
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function OpenFinanceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">{open ? <OpenFinancePanel /> : null}</DialogContent>
    </Dialog>
  )
}

function OpenFinancePanel() {
  const [status, setStatus] = useState<Status | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const apply = ({ data, error }: { data?: Status; error?: string }) => {
    if (error) setLoadError(error)
    else if (data) {
      setLoadError(null)
      setStatus(data)
    }
  }
  const load = async () => apply(await call<Status>({ action: 'status' }))

  useEffect(() => {
    let alive = true
    void call<Status>({ action: 'status' }).then((r) => {
      if (alive) apply(r)
    })
    return () => {
      alive = false
    }
  }, [])

  const sync = async () => {
    setSyncing(true)
    const { data, error } = await call<{ accounts: number; transactions: number; investments: number }>({ action: 'sync' })
    setSyncing(false)
    if (error) {
      toast.error(error)
    } else if (data) {
      toast.success(
        `Sincronizado: ${data.transactions} lançamento(s) novo(s), ${data.accounts} conta(s) nova(s), ${data.investments} investimento(s).`,
      )
      await refreshDB()
    }
    void load()
  }

  const remove = async () => {
    const { error } = await call({ action: 'remove' })
    if (error) return toast.error(error)
    toast.success('Credenciais removidas. Os dados já importados continuam no app.')
    void load()
  }

  if (editing || (status && !status.configured)) {
    return (
      <CredentialsForm
        initialItemIds={status?.itemIds ?? []}
        canCancel={!!status?.configured}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          void load()
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Open Finance</DialogTitle>
        <DialogDescription>Contas, lançamentos e investimentos vindos do Meu Pluggy.</DialogDescription>
      </DialogHeader>

      {loadError ? (
        <p className="text-sm text-destructive">{loadError}</p>
      ) : !status ? (
        <p className="hud text-[10px] text-muted-foreground">| CARREGANDO |</p>
      ) : (
        <div className="flex flex-col gap-2 text-sm">
          <p>
            {status.itemIds.length} {status.itemIds.length === 1 ? 'conexão configurada' : 'conexões configuradas'}.
          </p>
          <p className="text-muted-foreground">
            {status.lastSyncAt ? `Última sincronização: ${formatWhen(status.lastSyncAt)}` : 'Ainda não sincronizado.'}
          </p>
          {status.lastError ? <p className="text-destructive">{status.lastError}</p> : null}
        </div>
      )}

      <DialogFooter>
        {status?.configured ? (
          <>
            <Button type="button" variant="ghost" className="sm:mr-auto" onClick={() => void remove()}>
              Remover
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditing(true)}>
              Editar
            </Button>
            <Button type="button" disabled={syncing} onClick={() => void sync()}>
              <RefreshCw data-icon="inline-start" className={syncing ? 'animate-spin' : undefined} />
              {syncing ? 'Sincronizando…' : 'Sincronizar'}
            </Button>
          </>
        ) : null}
      </DialogFooter>
    </div>
  )
}

function CredentialsForm({
  initialItemIds,
  canCancel,
  onCancel,
  onSaved,
}: {
  initialItemIds: string[]
  canCancel: boolean
  onCancel: () => void
  onSaved: () => void
}) {
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [itemIds, setItemIds] = useState(initialItemIds.join('\n'))
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setPending(true)
    setError(null)
    const ids = itemIds.split(/[\s,;]+/).filter(Boolean)
    const res = await call({ action: 'save', clientId, clientSecret, itemIds: ids })
    setPending(false)
    if (res.error) return setError(res.error)
    toast.success('Open Finance configurado. Agora é só sincronizar.')
    onSaved()
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Configurar Open Finance</DialogTitle>
        <DialogDescription>
          Dados da sua aplicação no dashboard.pluggy.ai. Ficam guardados só no servidor; o app não consegue lê-los de volta.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="of-client-id">Client ID</FieldLabel>
          <Input id="of-client-id" value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" required />
        </Field>
        <Field>
          <FieldLabel htmlFor="of-client-secret">Client Secret</FieldLabel>
          <Input
            id="of-client-secret"
            type="password"
            value={clientSecret}
            onChange={(e) => setClientSecret(e.target.value)}
            autoComplete="off"
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="of-items">Item IDs</FieldLabel>
          <Textarea id="of-items" rows={3} value={itemIds} onChange={(e) => setItemIds(e.target.value)} placeholder="Um por linha" />
          <FieldDescription>O ID de cada conexão MeuPluggy, copiado do dashboard (até 5).</FieldDescription>
        </Field>
        {error ? <FieldError>{error}</FieldError> : null}
      </FieldGroup>
      <DialogFooter>
        {canCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? 'Verificando…' : 'Salvar'}
        </Button>
      </DialogFooter>
    </form>
  )
}
