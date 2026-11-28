// Procedurally drawn chest radiographs for the demo. They are not clinical images.

const SIZE = 1024

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0
    return state / 4294967296
  }
}

function softEllipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  blur: number,
  rotation = 0,
) {
  ctx.save()
  ctx.filter = `blur(${blur}px)`
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function stroke(
  ctx: CanvasRenderingContext2D,
  draw: () => void,
  color: string,
  width: number,
  blur: number,
) {
  ctx.save()
  ctx.filter = `blur(${blur}px)`
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = "round"
  ctx.beginPath()
  draw()
  ctx.stroke()
  ctx.restore()
}

function drawPosteroanterior(ctx: CanvasRenderingContext2D) {
  const c = SIZE / 2
  // Soft tissue silhouette and shoulders.
  softEllipse(ctx, c, 600, 400, 470, "rgb(92 92 92)", 30)
  softEllipse(ctx, c - 330, 250, 170, 110, "rgb(110 110 110)", 24, -0.3)
  softEllipse(ctx, c + 330, 250, 170, 110, "rgb(110 110 110)", 24, 0.3)
  // Lungs (radiolucent).
  softEllipse(ctx, c - 175, 520, 150, 300, "rgb(24 24 24)", 28, 0.06)
  softEllipse(ctx, c + 175, 520, 150, 300, "rgb(24 24 24)", 28, -0.06)
  // Mediastinum, spine and heart.
  softEllipse(ctx, c, 480, 62, 360, "rgb(170 170 170)", 16)
  softEllipse(ctx, c + 55, 650, 150, 125, "rgb(185 185 185)", 22, -0.35)
  // Diaphragm domes.
  softEllipse(ctx, c - 175, 860, 190, 90, "rgb(200 200 200)", 18)
  softEllipse(ctx, c + 175, 880, 190, 90, "rgb(200 200 200)", 18)
  // Ribs.
  for (let index = 0; index < 9; index += 1) {
    const y = 270 + index * 62
    for (const side of [-1, 1]) {
      stroke(
        ctx,
        () => {
          ctx.moveTo(c + side * 40, y)
          ctx.bezierCurveTo(
            c + side * 220,
            y - 70,
            c + side * 330,
            y + 10,
            c + side * 300,
            y + 90,
          )
        },
        "rgba(225,225,225,0.55)",
        13,
        2.5,
      )
    }
  }
  // Clavicles.
  for (const side of [-1, 1]) {
    stroke(
      ctx,
      () => {
        ctx.moveTo(c + side * 40, 245)
        ctx.quadraticCurveTo(c + side * 190, 205, c + side * 320, 225)
      },
      "rgba(235,235,235,0.8)",
      20,
      3,
    )
  }
  // Vertebrae.
  for (let y = 150; y < 900; y += 38) {
    softEllipse(ctx, c, y, 26, 14, "rgba(230,230,230,0.35)", 3)
  }
}

function drawLateral(ctx: CanvasRenderingContext2D) {
  const c = SIZE / 2
  softEllipse(ctx, c, 560, 330, 470, "rgb(90 90 90)", 32)
  // Lung field.
  softEllipse(ctx, c - 10, 520, 240, 320, "rgb(30 30 30)", 30, 0.05)
  // Heart shadow (anterior).
  softEllipse(ctx, c - 120, 640, 150, 160, "rgb(150 150 150)", 26, 0.4)
  // Spine (posterior).
  for (let y = 140; y < 920; y += 42) {
    softEllipse(ctx, c + 240, y, 46, 18, "rgba(220,220,220,0.55)", 3, 0.15)
  }
  // Sternum.
  stroke(
    ctx,
    () => {
      ctx.moveTo(c - 250, 250)
      ctx.quadraticCurveTo(c - 290, 480, c - 255, 700)
    },
    "rgba(230,230,230,0.65)",
    18,
    3,
  )
  // Ribs, overlapped.
  for (let index = 0; index < 8; index += 1) {
    const y = 260 + index * 70
    stroke(
      ctx,
      () => {
        ctx.moveTo(c + 240, y)
        ctx.bezierCurveTo(c + 80, y + 80, c - 150, y + 60, c - 250, y + 20)
      },
      "rgba(220,220,220,0.32)",
      11,
      3,
    )
  }
  // Diaphragm.
  softEllipse(ctx, c, 880, 300, 80, "rgb(200 200 200)", 20, -0.08)
}

export function createSimulatedXray(view: "pa" | "lateral") {
  const canvas = document.createElement("canvas")
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext("2d")
  if (!ctx) return canvas

  ctx.fillStyle = "#070707"
  ctx.fillRect(0, 0, SIZE, SIZE)
  if (view === "pa") drawPosteroanterior(ctx)
  else drawLateral(ctx)

  // Film grain.
  const random = seededRandom(view === "pa" ? 1934 : 2026)
  const image = ctx.getImageData(0, 0, SIZE, SIZE)
  for (let index = 0; index < image.data.length; index += 4) {
    const noise = (random() - 0.5) * 18
    image.data[index] += noise
    image.data[index + 1] += noise
    image.data[index + 2] += noise
  }
  ctx.putImageData(image, 0, 0)

  // Burned-in markers.
  ctx.fillStyle = "rgba(255,255,255,0.85)"
  ctx.font = "600 34px Inter, sans-serif"
  ctx.fillText(view === "pa" ? "R" : "L", 56, 92)
  ctx.font = "600 22px Inter, sans-serif"
  ctx.fillStyle = "rgba(255,255,255,0.7)"
  ctx.textAlign = "right"
  ctx.fillText("IMAGEN DE DEMOSTRACIÓN", SIZE - 48, SIZE - 48)
  return canvas
}

// Applies a gamma curve with a lookup table (canvas filters have no gamma).
export function applyGamma(source: HTMLCanvasElement, gamma: number) {
  const canvas = document.createElement("canvas")
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext("2d")
  const sourceCtx = source.getContext("2d")
  if (!ctx || !sourceCtx) return source
  const image = sourceCtx.getImageData(0, 0, source.width, source.height)
  const table = new Uint8ClampedArray(256)
  for (let value = 0; value < 256; value += 1) {
    table[value] = 255 * Math.pow(value / 255, 1 / gamma)
  }
  for (let index = 0; index < image.data.length; index += 4) {
    image.data[index] = table[image.data[index]]
    image.data[index + 1] = table[image.data[index + 1]]
    image.data[index + 2] = table[image.data[index + 2]]
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}
