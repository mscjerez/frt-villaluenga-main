import { site } from '@/config/site'

/**
 * A handwritten signature as pen strokes, not as an image: it stays sharp in the PDF and the backend never has to decode
 * a file. Points are integers inside a SIGNATURE_WIDTH × SIGNATURE_HEIGHT box, whatever the size of the screen.
 */
export type SignaturePoint = [x: number, y: number]
export type Signature = SignaturePoint[][]

export const SIGNATURE_WIDTH = 600
export const SIGNATURE_HEIGHT = 300
export const SIGNATURE_MAX_STROKES = 200
export const SIGNATURE_MAX_POINTS = 8000
/** Shorter than this (all strokes added up) is a dot or an accidental touch. */
const MIN_LENGTH = 80

export const countPoints = (s: Signature) => s.reduce((n, stroke) => n + stroke.length, 0)

export function isSignatureTooShort(s: Signature): boolean {
  let length = 0
  for (const stroke of s)
    for (let i = 1; i < stroke.length; i++) length += Math.hypot(stroke[i]![0] - stroke[i - 1]![0], stroke[i]![1] - stroke[i - 1]![1])
  return length < MIN_LENGTH
}

/** SVG path of one stroke, smoothed through the midpoints. PDFKit accepts the same syntax. */
export function strokePath(stroke: SignaturePoint[]): string {
  const [first, ...rest] = stroke
  if (!first) return ''
  // A dot: a zero-length line with round caps.
  if (rest.length === 0) return `M${first[0]} ${first[1]}L${first[0] + 0.1} ${first[1]}`
  let d = `M${first[0]} ${first[1]}`
  for (let i = 0; i < rest.length - 1; i++) {
    const [x, y] = rest[i]!
    const [nx, ny] = rest[i + 1]!
    d += `Q${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`
  }
  const last = rest[rest.length - 1]!
  return `${d}L${last[0]} ${last[1]}`
}

/** What the person signs, on screen and in the PDF. */
export const keyDeclaration = (organization: string) => `He recibido las llaves del ${site.name} para la estancia de ${organization}.`
