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

function withAlpha(color: string, alpha: number): string {
  const match = color.match(
    /rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/
  )
  if (!match) return color
  return `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${alpha})`
}

/** Draws a square card in the site's type, surface, and theme colors. */
export function paintShareCard(
  canvas: HTMLCanvasElement,
  model: ShareCardModel
): void {
  const size = SHARE_CARD_SIZE
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext("2d")
  if (!context) return

  const card = cssColor("--card")
  const foreground = cssColor("--foreground")
  const muted = cssColor("--muted-foreground")
  const primary = cssColor("--primary")
  const primaryFg = cssColor("--primary-foreground")
  const border = cssColor("--border")
  const pad = 72
  const inner = size - pad * 2

  context.clearRect(0, 0, size, size)
  context.fillStyle = card
  context.fillRect(0, 0, size, size)

  const wash = context.createLinearGradient(0, 0, size, size * 0.72)
  wash.addColorStop(0, withAlpha(primary, 0.16))
  wash.addColorStop(0.42, withAlpha(primary, 0))
  context.fillStyle = wash
  context.fillRect(0, 0, size, size)

  const countSize = fitCountSize(context, model.count, inner)
  const rowHeight = rowSize(model.rows.length)
  const rowFont = model.rows.length > 6 ? 28 : 32
  const pillHeight = model.oneIn ? 64 : 0
  const stack =
    102 +
    72 +
    44 +
    countSize +
    (pillHeight > 0 ? 28 + pillHeight : 0) +
    (model.rows.length > 0 ? 56 + model.rows.length * rowHeight : 0) +
    48
  let y = Math.max(pad, (size - stack) / 2)

  context.textBaseline = "top"
  context.textAlign = "left"
  context.fillStyle = foreground
  context.font = '650 44px "DM Sans Variable", sans-serif'
  context.fillText("HowManyMe", pad, y)
  y += 56

  context.fillStyle = muted
  context.font = '500 30px "DM Sans Variable", sans-serif'
  context.fillText(ellipsis(context, model.scope, inner), pad, y)
  y += 72

  context.fillStyle = muted
  context.font = '600 28px "DM Sans Variable", sans-serif'
  context.fillText(model.countLabel, pad, y)
  y += 44

  context.fillStyle = foreground
  context.font = `600 ${countSize}px "Geist Mono Variable", ui-monospace, monospace`
  context.fillText(model.count, pad, y)
  y += countSize + 28

  if (model.oneIn) {
    context.font = '650 32px "DM Sans Variable", sans-serif'
    const label = ellipsis(context, model.oneIn, inner - 56)
    const textWidth = context.measureText(label).width
    context.fillStyle = primary
    roundedRect(context, pad, y, textWidth + 56, pillHeight, 32)
    context.fill()
    context.fillStyle = primaryFg
    context.fillText(label, pad + 28, y + 16)
    y += pillHeight + 48
  }

  if (model.rows.length > 0) {
    context.strokeStyle = border
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(pad, y)
    context.lineTo(size - pad, y)
    context.stroke()
    y += 28
    for (const row of model.rows) {
      context.textAlign = "left"
      context.fillStyle = muted
      context.font = `500 ${rowFont}px "DM Sans Variable", sans-serif`
      context.fillText(ellipsis(context, row.question, inner * 0.48), pad, y)
      context.textAlign = "right"
      context.fillStyle = foreground
      context.font = `650 ${rowFont}px "DM Sans Variable", sans-serif`
      context.fillText(
        ellipsis(context, row.answer, inner * 0.48),
        size - pad,
        y
      )
      y += rowHeight
    }
    y += 20
  }

  context.textAlign = "left"
  context.fillStyle = muted
  context.font = '500 26px "DM Sans Variable", sans-serif'
  context.fillText(ellipsis(context, model.footnote, inner), pad, y)
}

function rowSize(count: number): number {
  if (count > 7) return 48
  if (count > 4) return 58
  return 72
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
