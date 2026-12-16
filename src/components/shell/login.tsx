import { useState, type FormEvent } from 'react'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useSession } from '@/hooks/session-context'
import { useIsDesktop } from '@/hooks/use-media-query'
import { supabaseConfigured } from '@/lib/supabase'
import { BlackHole } from './black-hole'

/** Entrada por e-mail e senha. Só as 2 contas criadas no Supabase conseguem entrar. */
export function Login() {
  const { signIn } = useSession()
  const isDesktop = useIsDesktop()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) return setError('Preencha e-mail e senha.')
    if (email.length > 254 || password.length > 128) return setError('E-mail ou senha incorretos.')
    setPending(true)
    setError(await signIn(email, password))
    setPending(false)
  }

  return (
    <>
      <BlackHole layout={isDesktop ? 'desktop' : 'mobile'} dim />
      <main className="relative z-10 grid min-h-svh place-items-center p-6">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <span className="brand mb-3 text-sm">
              life<span className="text-signal">·</span>finance
            </span>
            <CardTitle className="text-lg">Entrar</CardTitle>
            <CardDescription>Acesso restrito.</CardDescription>
          </CardHeader>
          <CardContent>
            {supabaseConfigured ? (
              <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="login-email">E-mail</FieldLabel>
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        setError(null)
                      }}
                      autoFocus
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="login-password">Senha</FieldLabel>
                    <Input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value)
                        setError(null)
                      }}
                    />
                  </Field>
                  {error ? <FieldError>{error}</FieldError> : null}
                </FieldGroup>
                <Button type="submit" size="lg" disabled={pending}>
                  <LogIn data-icon="inline-start" />
                  {pending ? 'Entrando…' : 'Entrar'}
                </Button>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">
                O servidor ainda não foi configurado. Preencha o arquivo <code>.env.local</code> com a URL e a chave
                publishable do Supabase (veja <code>.env.example</code>) e reinicie o <code>npm run dev</code>.
              </p>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  )
}
