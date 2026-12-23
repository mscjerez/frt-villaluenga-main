import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { ArrowLeft, CheckCircle2, Download } from 'lucide-react'
import type { Booking } from '@/domain/booking'
import { isSignatureTooShort, keyDeclaration, type Signature } from '@/domain/signature'
import { API_BASE, ApiError } from '@/api/client'
import { site } from '@/config/site'
import { fmtDateTime, fmtRange } from '@/lib/format'
import { isValidDniNie } from '@/lib/validation'
import { withBase } from '@/lib/base'
import { Alert, Button, Field, Input, Spinner } from '@/components/ui'
import { useAuth } from './auth'
import { useBooking, useSignHandover } from './queries'
import { SignaturePad } from './SignaturePad'

/**
 * The group signs here on the admin's phone, tablet or laptop when it collects the keys. Outside AdminLayout on purpose:
 * the person signing sees only their own delivery, not the menu or other bookings.
 */
export function KeyHandoverPage() {
  const { id = '' } = useParams()
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  return <Handover id={id} />
}

function Handover({ id }: { id: string }) {
  const { data: b, isLoading } = useBooking(id)
  // Kept here, not in the form: saving updates the booking, which unmounts the form.
  const sign = useSignHandover(id)
  const back = `/admin/reservas/${id}`

  if (isLoading) return <Spinner />
  if (sign.data) return <Done booking={sign.data} back={back} />
  const blocked = !b
    ? 'Reserva no encontrada.'
    : b.status !== 'confirmed' && b.status !== 'refund'
      ? 'Las llaves se entregan cuando la reserva está confirmada.'
      : b.keys === 'returned'
        ? 'Las llaves de esta reserva ya están devueltas.'
        : b.keys === 'handed' && b.keyHandover
          ? 'La entrega de llaves de esta reserva ya está firmada.'
          : null
  if (!b || blocked)
    return (
      <Shell back={b ? back : '/admin/reservas'}>
        <h1 className="text-3xl font-bold tracking-tight">Entrega de llaves</h1>
        <Alert tone="amber" className="mt-6">
          {blocked}
        </Alert>
      </Shell>
    )
  return (
    <Shell back={back}>
      <SignForm booking={b} sign={sign} />
    </Shell>
  )
}

function SignForm({ booking: b, sign }: { booking: Booking; sign: ReturnType<typeof useSignHandover> }) {
  const [name, setName] = useState('')
  const [dni, setDni] = useState('')
  const [signature, setSignature] = useState<Signature>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const clear = (key: string) => setErrors(({ [key]: _, ...rest }) => rest)

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    const found: Record<string, string> = {}
    if (name.trim().length < 3) found.name = 'Indica el nombre y apellidos.'
    if (!isValidDniNie(dni)) found.dni = 'DNI o NIE no válido. Revisa los números y la letra.'
    if (isSignatureTooShort(signature)) found.signature = 'Falta la firma.'
    setErrors(found)
    if (Object.keys(found).length) return
    sign.mutate({ name: name.trim(), dni, signature }, { onError: (e) => e instanceof ApiError && setErrors(e.fieldErrors) })
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1 className="text-3xl font-bold tracking-tight">Entrega de llaves</h1>
      <p className="mt-2 text-ink-soft">
        {b.organization} · {fmtRange(b.arrivalDate, b.departureDate)} · <span className="tabular">{b.reference}</span>
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-lg font-semibold">Quién recoge las llaves</h2>
        <Button
          variant="secondary"
          size="sm"
          disabled={sign.isPending}
          onClick={() => {
            setName(b.responsibleName)
            setDni(b.dni)
            setErrors(({ name: _n, dni: _d, ...rest }) => rest)
          }}
        >
          Es la persona responsable
        </Button>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1.6fr_1fr]">
        <Field label="Nombre y apellidos" error={errors.name}>
          {(p) => (
            <Input autoComplete="off" maxLength={120} disabled={sign.isPending} value={name} onChange={(e) => (setName(e.target.value), clear('name'))} {...p} />
          )}
        </Field>
        <Field label="DNI / NIE" error={errors.dni}>
          {(p) => (
            <Input
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              disabled={sign.isPending}
              className="font-mono uppercase"
              value={dni}
              onChange={(e) => (setDni(e.target.value), clear('dni'))}
              {...p}
            />
          )}
        </Field>
      </div>

      <p className="mt-8 text-lg leading-relaxed">{keyDeclaration(b.organization)}</p>
      <div className="mt-4">
        <SignaturePad value={signature} onChange={(s) => (setSignature(s), clear('signature'))} error={errors.signature} disabled={sign.isPending} />
      </div>

      {sign.isError && Object.keys(errors).length === 0 && (
        <Alert className="mt-4">{sign.error instanceof ApiError ? sign.error.message : 'No se ha podido guardar la firma.'}</Alert>
      )}
      <Button type="submit" size="lg" className="mt-6 w-full" loading={sign.isPending}>
        {sign.isPending ? 'Guardando…' : 'Firmar y recoger las llaves'}
      </Button>
      <p className="mt-4 text-xs text-ink-soft">
        {site.dataController.name} guarda estos datos y la firma para acreditar la entrega.{' '}
        <a href={withBase('/privacidad')} target="_blank" rel="noopener" className="underline">
          Política de privacidad
        </a>
      </p>
    </form>
  )
}

function Done({ booking: b, back }: { booking: Booking; back: string }) {
  const h = b.keyHandover!
  return (
    <Shell>
      <CheckCircle2 className="size-12 text-free" aria-hidden />
      <h1 className="mt-4 text-3xl font-bold tracking-tight" role="status">
        Entrega firmada
      </h1>
      <p className="mt-2 text-ink-soft">
        {h.name} ha recogido las llaves el {fmtDateTime(h.signedAt)}.
      </p>
      <Alert tone={h.emailedAt ? 'green' : 'amber'} className="mt-6">
        {h.emailedAt
          ? `Se ha enviado una copia del documento a ${site.contactEmail}.`
          : 'La firma está guardada, pero no se ha podido enviar la copia por correo. Puedes reenviarla desde la reserva.'}
      </Alert>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Link to={back} replace className="inline-flex h-12 items-center rounded-lg bg-encina-600 px-6 font-medium text-white hover:bg-encina-700">
          Volver a la reserva
        </Link>
        <a href={`${API_BASE}/admin/bookings/${b.id}/key-handover`} className="inline-flex items-center gap-1.5 text-sm font-medium text-encina-600 hover:underline">
          <Download className="size-4" aria-hidden />
          Descargar el PDF
        </a>
      </div>
    </Shell>
  )
}

function Shell({ back, children }: { back?: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-cal">
      <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-8 flex items-center justify-between gap-4">
          <p className="font-display font-bold text-encina-700">{site.name}</p>
          {back && (
            <Link to={back} replace className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
              <ArrowLeft className="size-4" aria-hidden />
              Volver
            </Link>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}
