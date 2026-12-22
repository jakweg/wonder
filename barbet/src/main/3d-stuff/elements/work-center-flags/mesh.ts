import { QUAD_TRIANGLE_CORNERS, UNIT_CUBE_FACES, Vec3, VERTICES_PER_CUBE } from '@3d/geometry/unit-cube'
import { InterleavedAttributesLayout } from '@3d/gpu-resources/ultimate-gpu-pipeline'

const PENNANT_BLUE = 0x2278f0
const POLE_PARTS: readonly (readonly [number, Vec3, Vec3])[] = [
  [0x4c3724, [0.09, 0.05, 0.09], [0, 0.025, 0]], // base peg flush on y = 0
  [0x62472f, [0.044, 0.94, 0.044], [0, 0.47, 0]], // pole rising above 1..3 ground stacks
  [0x7ec0ff, [0.068, 0.048, 0.068], [0, 0.96, 0]], // finial cap
]

// 3 pole cuboids (108 verts) + solid triangular pennant prism (2 triangles + 3 edge quads = 24 verts)
export const WORK_CENTER_FLAG_VERTEX_COUNT = POLE_PARTS.length * VERTICES_PER_CUBE + 24

type FlagVert = readonly [Vec3, number]

const triangleNormal = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
  const e1x = b[0] - a[0],
    e1y = b[1] - a[1],
    e1z = b[2] - a[2]
  const e2x = c[0] - a[0],
    e2y = c[1] - a[1],
    e2z = c[2] - a[2]
  const nx = e1y * e2z - e1z * e2y
  const ny = e1z * e2x - e1x * e2z
  const nz = e1x * e2y - e1y * e2x
  const len = Math.hypot(nx, ny, nz) || 1
  return [nx / len, ny / len, nz / len]
}

export const buildWorkCenterFlagMesh = (
  layout: InterleavedAttributesLayout<'position' | 'normal' | 'colorAndFlutter'>,
): Uint8Array => {
  const { strideBytes, elementOffsets } = layout
  const strideF32 = strideBytes / Float32Array.BYTES_PER_ELEMENT
  const buffer = new ArrayBuffer(WORK_CENTER_FLAG_VERTEX_COUNT * strideBytes)
  const f32 = new Float32Array(buffer)
  const u8 = new Uint8Array(buffer)
  let vertexIndex = 0

  const pushVertex = (pos: Vec3, normal: Vec3, color: number, flutter: number): void => {
    const bf = vertexIndex * strideF32
    const bb = vertexIndex * strideBytes
    f32[bf + elementOffsets.position + 0] = pos[0]
    f32[bf + elementOffsets.position + 1] = pos[1]
    f32[bf + elementOffsets.position + 2] = pos[2]
    f32[bf + elementOffsets.normal + 0] = normal[0]
    f32[bf + elementOffsets.normal + 1] = normal[1]
    f32[bf + elementOffsets.normal + 2] = normal[2]
    u8[bb + elementOffsets.colorAndFlutter + 0] = (color >> 16) & 0xff
    u8[bb + elementOffsets.colorAndFlutter + 1] = (color >> 8) & 0xff
    u8[bb + elementOffsets.colorAndFlutter + 2] = color & 0xff
    u8[bb + elementOffsets.colorAndFlutter + 3] = flutter
    vertexIndex++
  }

  const pushTri = (a: FlagVert, b: FlagVert, c: FlagVert): void => {
    const n = triangleNormal(a[0], b[0], c[0])
    pushVertex(a[0], n, PENNANT_BLUE, a[1])
    pushVertex(b[0], n, PENNANT_BLUE, b[1])
    pushVertex(c[0], n, PENNANT_BLUE, c[1])
  }

  const pushQuad = (a: FlagVert, b: FlagVert, c: FlagVert, d: FlagVert): void => {
    pushTri(a, b, c)
    pushTri(a, c, d)
  }

  for (const [color, [sx, sy, sz], [ox, oy, oz]] of POLE_PARTS) {
    for (const face of UNIT_CUBE_FACES) {
      for (const cornerIdx of QUAD_TRIANGLE_CORNERS) {
        const corner = face.corners[cornerIdx]!
        pushVertex([corner[0] * sx + ox, corner[1] * sy + oy, corner[2] * sz + oz], face.normal, color, 0)
      }
    }
  }

  // Solid 3D triangular blue pennant prism (hoist x=0.02..tip x=0.46, y=0.44..0.94, thickness 0.028)
  const topPos: FlagVert = [[0.02, 0.94, 0.014], 0]
  const botPos: FlagVert = [[0.02, 0.44, 0.014], 0]
  const tipPos: FlagVert = [[0.46, 0.69, 0.014], 255]
  const topNeg: FlagVert = [[0.02, 0.94, -0.014], 0]
  const botNeg: FlagVert = [[0.02, 0.44, -0.014], 0]
  const tipNeg: FlagVert = [[0.46, 0.69, -0.014], 255]

  pushTri(topPos, botPos, tipPos)
  pushTri(topNeg, tipNeg, botNeg)
  pushQuad(topPos, tipPos, tipNeg, topNeg)
  pushQuad(botPos, botNeg, tipNeg, tipPos)
  pushQuad(topPos, topNeg, botNeg, botPos)

  return new Uint8Array(buffer)
}
