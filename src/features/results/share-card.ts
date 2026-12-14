export const SHARE_CARD_SIZE = 1080

export type ShareCardRow = {
  question: string
  answer: string
}

export type ShareCardModel = {
  scope: string
  countLabel: string
  count: string
  oneIn: string | null
  rows: ShareCardRow[]
  footnote: string
}

function cssColor(variable: string): string {
  const probe = document.createElement("span")
  probe.style.color = `var(${variable})`
  probe.style.position = "absolute"
  probe.style.left = "-9999px"
  document.body.appendChild(probe)
  const specified = getComputedStyle(probe).color
  probe.remove()
  return toCanvasColor(specified)
}

/** Canvas rejects oklch(), which is what the theme variables compute to. */
function toCanvasColor(specified: string): string {
  const oklch = specified.match(
    /oklch\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)(?:\s*\/\s*([0-9.]+)(%?)\s*)?\)/
  )
  if (!oklch) return specified.startsWith("rgb") ? specified : "rgb(0, 0, 0)"
  const lightness = Number(oklch[1])
  const chroma = Number(oklch[2])
  const hue = Number(oklch[3])
  let alpha = 1
  if (oklch[4] !== undefined) {
    alpha = Number(oklch[4])
    if (oklch[5] === "%") alpha /= 100
  }
  const radians = (hue * Math.PI) / 180
  const a = chroma * Math.cos(radians)
  const b = chroma * Math.sin(radians)
  const lmsL = lightness + 0.3963377774 * a + 0.2158037573 * b
  const lmsM = lightness - 0.1055613458 * a - 0.0638541728 * b
  const lmsS = lightness - 0.0894841775 * a - 1.291485548 * b
  const l = lmsL ** 3
  const m = lmsM ** 3
  const s = lmsS ** 3
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  const channels = linear.map((channel) => {
    const clamped = Math.min(1, Math.max(0, channel))
    const encoded =
      clamped <= 0.0031308
        ? 12.92 * clamped
        : 1.055 * clamped ** (1 / 2.4) - 0.055
    return Math.round(Math.min(1, Math.max(0, encoded)) * 255)
  })
  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${alpha})`
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  context.beginPath()
  context.roundRect(x, y, width, height, radius)
}

function ellipsis(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (context.measureText(text).width <= maxWidth) return text
  let next = text
  while (next.length > 1 && context.measureText(`${next}…`).width > maxWidth) {
    next = next.slice(0, -1)
  }
  return `${next}…`
}

/** Draws the square result card in the current theme colors. */
export function paintShareCard(
  canvas: HTMLCanvasElement,
  model: ShareCardModel
): void {
  const size = SHARE_CARD_SIZE
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext("2d")
  if (!context) return

  const card = cssColor("--background")
  const foreground = cssColor("--foreground")
  const muted = cssColor("--muted-foreground")
  const primary = cssColor("--primary")
  const border = cssColor("--border")
  const pad = 84

  context.clearRect(0, 0, size, size)
  context.save()
  roundedRect(context, 0, 0, size, size, 72)
  context.clip()
  context.fillStyle = card
  context.fillRect(0, 0, size, size)

  context.globalAlpha = 0.22
  context.fillStyle = primary
  context.beginPath()
  context.arc(size * 0.96, size * 0.04, 300, 0, Math.PI * 2)
  context.fill()
  context.globalAlpha = 0.12
  context.beginPath()
  context.arc(size * 0.02, size * 0.98, 240, 0, Math.PI * 2)
  context.fill()
  context.globalAlpha = 1

  context.fillStyle = primary
  context.fillRect(0, 0, size, 18)

  context.fillStyle = primary
  context.font = '650 42px "DM Sans Variable", sans-serif'
  context.textBaseline = "top"
  context.textAlign = "left"
  context.fillText("HowManyMe", pad, 64)

  context.fillStyle = muted
  context.font = '500 30px "DM Sans Variable", sans-serif'
  context.fillText(ellipsis(context, model.scope, size - pad * 2), pad, 128)

  context.fillStyle = muted
  context.font = '600 26px "DM Sans Variable", sans-serif'
  context.fillText(model.countLabel, pad, 250)

  context.fillStyle = primary
  context.font = '600 118px "Geist Mono Variable", monospace'
  const countSize = fitCountSize(context, model.count, size - pad * 2)
  context.font = `600 ${countSize}px "Geist Mono Variable", monospace`
  context.fillText(model.count, pad, 300)

  let cursor = 300 + countSize + 28
  if (model.oneIn) {
    context.fillStyle = foreground
    context.font = '600 36px "DM Sans Variable", sans-serif'
    context.fillText(
      ellipsis(context, model.oneIn, size - pad * 2),
      pad,
      cursor
    )
    cursor += 64
  }

  context.strokeStyle = border
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(pad, cursor)
  context.lineTo(size - pad, cursor)
  context.stroke()
  cursor += 48

  const rowHeight = model.rows.length > 7 ? 52 : 64
  const rowFont = model.rows.length > 7 ? 26 : 30
  for (const row of model.rows) {
    if (cursor > size - 140) break
    context.font = `500 ${rowFont}px "DM Sans Variable", sans-serif`
    context.fillStyle = muted
    context.textAlign = "left"
    const question = ellipsis(context, row.question, (size - pad * 2) * 0.46)
    context.fillText(question, pad, cursor)
    context.font = `650 ${rowFont}px "DM Sans Variable", sans-serif`
    context.fillStyle = foreground
    context.textAlign = "right"
    const answer = ellipsis(context, row.answer, (size - pad * 2) * 0.5)
    context.fillText(answer, size - pad, cursor)
    cursor += rowHeight
  }

  context.textAlign = "left"
  context.fillStyle = muted
  context.font = '500 26px "DM Sans Variable", sans-serif'
  context.fillText(
    ellipsis(context, model.footnote, size - pad * 2),
    pad,
    size - 84
  )
  context.strokeStyle = primary
  context.lineWidth = 10
  roundedRect(context, 12, 12, size - 24, size - 24, 60)
  context.stroke()
  context.restore()
}

function fitCountSize(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): number {
  let size = 118
  context.font = `600 ${size}px "Geist Mono Variable", monospace`
  while (size > 64 && context.measureText(text).width > maxWidth) {
    size -= 6
    context.font = `600 ${size}px "Geist Mono Variable", monospace`
  }
  return size
}
