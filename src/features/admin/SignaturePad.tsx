import { useRef, useState, type PointerEvent } from 'react'
import { Eraser } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn } from '@/lib/cn'
import {
  SIGNATURE_HEIGHT,
  SIGNATURE_MAX_POINTS,
  SIGNATURE_MAX_STROKES,
  SIGNATURE_WIDTH,
  countPoints,
  strokePath,
  type Signature,
  type SignaturePoint,
} from '@/domain/signature'

/** Points closer than this to the previous one are dropped: they add size, not detail. */
const MIN_STEP = 3

interface Props {
  value: Signature
  onChange: (s: Signature) => void
  error?: string
  disabled?: boolean
}

/** Sign with a finger, a stylus or the mouse. The SVG scales with the screen, so rotating it keeps the signature. */
export function SignaturePad({ value, onChange, error, disabled }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  // The stroke being drawn. The ref collects every point; the state only repaints.
  const drawing = useRef<{ pointer: number; stroke: SignaturePoint[] } | null>(null)
  const [current, setCurrent] = useState<SignaturePoint[]>([])

  const toPoint = (e: { clientX: number; clientY: number }): SignaturePoint => {
    const r = svg.current!.getBoundingClientRect()
    const scale = (v: number, size: number, max: number) => Math.min(max, Math.max(0, Math.round((v / size) * max)))
    return [scale(e.clientX - r.left, r.width, SIGNATURE_WIDTH), scale(e.clientY - r.top, r.height, SIGNATURE_HEIGHT)]
  }

  const start = (e: PointerEvent) => {
    // A second finger or the palm doesn't start another stroke.
    if (disabled || drawing.current || e.button !== 0) return
    if (value.length >= SIGNATURE_MAX_STROKES || countPoints(value) >= SIGNATURE_MAX_POINTS) return
    svg.current!.setPointerCapture(e.pointerId)
    drawing.current = { pointer: e.pointerId, stroke: [toPoint(e)] }
    setCurrent(drawing.current.stroke)
  }

  const move = (e: PointerEvent) => {
    const d = drawing.current
    if (d?.pointer !== e.pointerId) return
    const native = e.nativeEvent
    const events = native.getCoalescedEvents?.() ?? []
    const room = SIGNATURE_MAX_POINTS - countPoints(value)
    for (const ev of events.length ? events : [native]) {
      const p = toPoint(ev)
      const last = d.stroke[d.stroke.length - 1]!
      if (d.stroke.length < room && Math.hypot(p[0] - last[0], p[1] - last[1]) >= MIN_STEP) d.stroke.push(p)
    }
    setCurrent([...d.stroke])
  }

  const end = (e: PointerEvent) => {
    const d = drawing.current
    if (d?.pointer !== e.pointerId) return
    drawing.current = null
    // Lifting the pen can come without a last move event.
    if (e.type === 'pointerup') {
      const p = toPoint(e)
      const last = d.stroke[d.stroke.length - 1]!
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= MIN_STEP && countPoints(value) + d.stroke.length < SIGNATURE_MAX_POINTS) d.stroke.push(p)
    }
    setCurrent([])
    onChange([...value, d.stroke])
  }

  const empty = value.length === 0 && current.length === 0
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <p id="signature-label" className="text-sm font-medium text-ink">
          Firma
        </p>
        <Button variant="ghost" size="sm" disabled={empty || disabled} onClick={() => onChange([])}>
          <Eraser className="size-4" aria-hidden />
          Borrar firma
        </Button>
      </div>
      <div className={cn('relative mt-1.5 overflow-hidden rounded-xl border bg-paper', error ? 'border-busy' : 'border-piedra-300')}>
        {empty && (
          <p className="pointer-events-none absolute inset-x-6 bottom-[22%] border-t border-dashed border-piedra-300 pt-2 text-center text-sm text-ink-soft">
            Firma aquí con el dedo, un lápiz o el ratón
          </p>
        )}
        <svg
          ref={svg}
          role="img"
          aria-labelledby="signature-label"
          aria-describedby={error ? 'signature-error' : undefined}
          viewBox={`0 0 ${SIGNATURE_WIDTH} ${SIGNATURE_HEIGHT}`}
          className="relative block w-full cursor-crosshair touch-none select-none text-ink"
          style={{ aspectRatio: `${SIGNATURE_WIDTH} / ${SIGNATURE_HEIGHT}` }}
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        >
          {value.map((s, i) => (
            <path key={i} d={strokePath(s)} />
          ))}
          {current.length > 0 && <path d={strokePath(current)} />}
        </svg>
      </div>
      {error && (
        <p id="signature-error" role="alert" className="mt-1.5 text-xs font-medium text-busy">
          {error}
        </p>
      )}
    </div>
  )
}
