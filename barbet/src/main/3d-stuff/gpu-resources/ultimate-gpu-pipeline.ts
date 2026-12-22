import {
  GlobalUniformBlockDeclaration,
  PIConstantHeader,
  PrecisionHeader,
  RotationVectorsDeclaration,
  VersionHeader,
} from '@3d/common-shader'
import DrawingContext from '@3d/gpu-resources/drawing-context'
import { createTicketAllocatedBuffer, TicketAllocatedBuffer } from '@3d/gpu-resources/ticket-allocated-buffer'
import { TextureSlot } from '@3d/texture-slot-counter'
import { DEBUG } from '@build'
import TypedArray from '@seampan/typed-array'

export enum AttrType {
  Float,
  UByte,
  UShort,
  UInt,
}

export enum TextureFormat {
  R8UI,
  R32F,
  RGBA16F,
}

const getGlName = (count: number, type: AttrType) => {
  switch (count) {
    case 1: {
      switch (type) {
        case AttrType.Float:
          return 'float'
        case AttrType.UByte:
        case AttrType.UShort:
        case AttrType.UInt:
          return 'uint'
      }
    }
    case 2:
    case 3:
    case 4: {
      switch (type) {
        case AttrType.Float:
          return 'vec' + count
        case AttrType.UByte:
        case AttrType.UShort:
        case AttrType.UInt:
          return 'uvec' + count
      }
    }
  }
  throw new Error()
}

const isInt = (type: AttrType) => type !== AttrType.Float
const getBytesSize = (type: AttrType) => {
  switch (type) {
    case AttrType.UInt:
    case AttrType.Float:
      return 4
    case AttrType.UShort:
      return 2
    case AttrType.UByte:
      return 1
    default:
      throw new Error()
  }
}

export interface InterleavedAttributesLayout<K extends string> {
  readonly strideBytes: number
  readonly byteOffsets: Readonly<Record<K, number>>
  readonly elementOffsets: Readonly<Record<K, number>>
}

export const computeAttributesLayout = <T extends Record<string, { readonly count: number; readonly type: AttrType }>>(
  attributes: T,
): InterleavedAttributesLayout<Extract<keyof T, string>> => {
  let byteOffset = 0
  let maxComponentBytes = 1
  const byteOffsets: Record<string, number> = {}
  const elementOffsets: Record<string, number> = {}

  for (const [key, attribute] of Object.entries(attributes)) {
    const componentBytes = getBytesSize(attribute.type)
    if (componentBytes > maxComponentBytes) {
      maxComponentBytes = componentBytes
    }
    if (byteOffset % componentBytes !== 0) {
      throw new Error(`Attribute '${key}' at byte offset ${byteOffset} is not aligned to ${componentBytes} bytes.`)
    }
    byteOffsets[key] = byteOffset
    elementOffsets[key] = byteOffset / componentBytes
    byteOffset += attribute.count * componentBytes
  }

  if (byteOffset % maxComponentBytes !== 0) {
    throw new Error(
      `Interleaved stride ${byteOffset} bytes is not aligned to max component size ${maxComponentBytes} bytes.`,
    )
  }

  return {
    strideBytes: byteOffset,
    byteOffsets: byteOffsets as Readonly<Record<Extract<keyof T, string>, number>>,
    elementOffsets: elementOffsets as Readonly<Record<Extract<keyof T, string>, number>>,
  }
}
const getGlValue = (gl: WebGL2RenderingContext, type: AttrType) => {
  switch (type) {
    case AttrType.Float:
      return gl['FLOAT']
    case AttrType.UShort:
      return gl['UNSIGNED_SHORT']
    case AttrType.UByte:
      return gl['UNSIGNED_BYTE']
    case AttrType.UInt:
      return gl['UNSIGNED_INT']
    default:
      throw new Error()
  }
}

type AttributeSpecification<B extends string | symbol | number> = {
  count: number
  divisor?: number
} & (
  | { type: AttrType.Float } // float can't be normalized
  | { type: Exclude<AttrType, AttrType.Float>; normalize?: boolean }
) &
  (
    | {
        disabled: true
      }
    | {
        disabled?: false
        bindTo: Partial<Record<B, true>>
      }
  )

type UniformSpecification = { type: string }
type VaryingSpecification = { type: string; flat?: boolean }
type TextureSamplerSpecification = {}
type TextureSpecification = {
  textureSlot: TextureSlot
  float32?: boolean
  format?: TextureFormat
  linearFiltering?: boolean
  clampToEdge?: boolean
  /**
   * When true, skips creating/binding a per-spec WebGLTexture because `textureSlot`
   * is already allocated and uploaded centrally in `makeShaderGlobals` (only binds the sampler uniform).
   */
  external?: boolean
}

const resolveTextureFormat = (spec: TextureSpecification): TextureFormat => {
  if (spec.format !== undefined) return spec.format
  return spec.float32 ? TextureFormat.R32F : TextureFormat.R8UI
}

type IfAny<T, Y, N> = 0 extends 1 & T ? Y : N
type NeverIfAny<T> = IfAny<T, never, T>

export interface Spec<
  B extends string | number | symbol,
  P extends string | number | symbol,
  U extends string | number | symbol,
  T extends string | number | symbol,
  AM extends Record<P, string | number | symbol> = any,
> {
  buffers?: Record<
    B,
    { dynamic: boolean; element?: true; usesTicketBasedAllocations?: true; initialBytesCapacity?: number }
  >
  programs?: Record<
    P,
    {
      utilDeclarations?:
        string | ((variables: Record<NeverIfAny<T> | NeverIfAny<U> | NeverIfAny<AM[P]> | string, string>) => string)

      vertexMain: (variables: Record<NeverIfAny<T> | NeverIfAny<U> | NeverIfAny<AM[P]> | string, string>) => string
      vertexFinalPosition: string

      skipWorldTransform?: boolean

      drawElements?: Partial<Record<B, true>>

      fragmentMain: (variables: Record<NeverIfAny<T> | NeverIfAny<U> | NeverIfAny<AM[P]> | string, string>) => string
      fragmentFinalColor: string
      fragmentEntityId?: string

      attributes?: Record<AM[P], AttributeSpecification<B>>

      varyings?: Record<string, VaryingSpecification>

      uniforms?: Record<U, UniformSpecification>
      textureSamplers?: Partial<Record<T, TextureSamplerSpecification>>
    }
  >
  textures?: Record<T, TextureSpecification>
}

type AnySpec<
  S extends Spec<keyof S['buffers'], keyof S['programs'], keyof S['programs'][any]['uniforms'], keyof S['textures']>,
> = Spec<keyof S['buffers'], keyof S['programs'], keyof S['programs'][any]['uniforms'], keyof S['textures']>

type ProgramAttributes<Prog> = Prog extends { readonly attributes: infer A } ? A : {}

type AttributesBoundToBuffer<S extends AnySpec<S>, B> = {
  [P in keyof S['programs']]: {
    [A in keyof ProgramAttributes<S['programs'][P]>]: ProgramAttributes<S['programs'][P]>[A] extends {
      readonly bindTo: { readonly [K in B & PropertyKey]: true }
    }
      ? A
      : never
  }[keyof ProgramAttributes<S['programs'][P]>]
}[keyof S['programs']] &
  string

interface BoundAttributePointer {
  readonly index: number
  readonly count: number
  readonly glType: number
  readonly isInteger: boolean
  readonly normalize: boolean
  readonly byteOffset: number
}

interface InstancedBufferBinding {
  readonly buffer: WebGLBuffer
  readonly strideBytes: number
  readonly glStride: number
  readonly attributes: readonly BoundAttributePointer[]
}

type Implementation<S extends AnySpec<S>> = {
  buffers: {
    [B in keyof S['buffers']]: (S['buffers'][B] extends { usesTicketBasedAllocations: true }
      ? TicketAllocatedBuffer
      : {
          setSize: (bytes: number) => void
          setPartialContent: (value: TypedArray, destinationByteOffset: number) => void
          setContent: (value: TypedArray) => void
        }) & {
      readonly layout: InterleavedAttributesLayout<AttributesBoundToBuffer<S, B>>
    }
  }
  programs: {
    [P in keyof S['programs']]: {
      use: () => void
      finish: () => void
      drawArraysInstancedRange: (
        firstVertexIndex: number,
        vertexCount: number,
        baseInstance: number,
        instanceCount: number,
      ) => void
      unsafeUniformLocations: Record<
        S['programs'][P] extends { uniforms: infer U } ? keyof U : never,
        WebGLUniformLocation
      >
    } & DrawingContext
  }
  textures: Record<
    keyof S['textures'],
    {
      setSize: (width: number, height: number) => void
      setPartialContent2D: (
        value: TypedArray,
        destinationX: number,
        destinationY: number,
        width: number,
        height: number,
      ) => void
      setContentSquare: (value: TypedArray, sizeInOneDimension: number) => void
      setContent2D: (value: TypedArray, width: number, height: number) => void
    }
  >
}

export const createFromSpec = <S extends AnySpec<S>>(
  gl: WebGL2RenderingContext,
  s: S,
  globalDrawingContext: DrawingContext,
): Implementation<S> => {
  const buffers = createBuffers(gl, s)
  const textures = createTextures(gl, s)
  const programs = createPrograms(gl, s, textures, buffers, globalDrawingContext)

  bindAttributesToBuffers(gl, buffers, programs)

  return {
    buffers,
    textures,
    programs,
  }
}

function bindAttributesToBuffers(gl: WebGL2RenderingContext, buffers: any, programs: any) {
  for (const program of Object.values(programs)) {
    ;(program as any).use()
    const attributeLocations = (program as any).attributes as Record<any, number>
    const allAttributes = ((program as any).spec.attributes ?? {}) as Record<any, AttributeSpecification<any>>

    const attributesByBuffer = new Map<string, Record<string, AttributeSpecification<any>>>()

    for (const [key, attributeSpec] of Object.entries(allAttributes)) {
      const index = attributeLocations[key]

      if (attributeSpec.disabled === true) {
        if (index !== undefined) {
          gl.disableVertexAttribArray(index)
        }
        continue
      }

      const [bufferName, ...rest] = Object.keys(attributeSpec.bindTo)
      if (!bufferName || rest.length) {
        throw new Error(`Attribute '${key}' has no buffer binding ('bindTo').`)
      }

      let group = attributesByBuffer.get(bufferName)
      if (!group) {
        group = {}
        attributesByBuffer.set(bufferName, group)
      }
      group[key] = attributeSpec
    }

    for (const [bufferName, group] of attributesByBuffer.entries()) {
      const foundBuffer = buffers[bufferName]
      if (!foundBuffer?.unsafePointer || foundBuffer?.spec?.element) {
        throw new Error(`Buffer '${bufferName}' not found, is an element buffer, or has no pointer.`)
      }

      const layout = computeAttributesLayout(group)
      if (foundBuffer.layout.strideBytes > 0 && foundBuffer.layout.strideBytes !== layout.strideBytes) {
        throw new Error(
          `Conflicting attribute layouts bound to buffer '${bufferName}' (${foundBuffer.layout.strideBytes} vs ${layout.strideBytes} bytes).`,
        )
      }
      foundBuffer.layout = layout

      // Bind the buffer *once* for this group of attributes
      gl.bindBuffer(gl.ARRAY_BUFFER, foundBuffer.unsafePointer)

      const entries = Object.entries(group)
      const isInterleaved = entries.length > 1
      const glStride = isInterleaved ? layout.strideBytes : 0
      const instancedAttributes: BoundAttributePointer[] = []

      // Set pointers for each active attribute in this buffer
      for (const [key, attribute] of entries) {
        const index = attributeLocations[key]
        if (index === undefined) continue

        const type = attribute.type
        const glType = getGlValue(gl, type)
        const offset = layout.byteOffsets[key]!
        const isInteger = (attribute as any).normalize === undefined ? isInt(type) : false
        const normalize = (attribute as any).normalize ?? false

        gl.enableVertexAttribArray(index)

        if (isInteger) {
          gl.vertexAttribIPointer(index, attribute.count, glType, glStride, offset)
        } else {
          gl.vertexAttribPointer(index, attribute.count, glType, normalize, glStride, offset)
        }

        if (attribute.divisor !== undefined) {
          gl.vertexAttribDivisor(index, attribute.divisor)
          if (attribute.divisor > 0) {
            instancedAttributes.push({
              index,
              count: attribute.count,
              glType,
              isInteger,
              normalize,
              byteOffset: offset,
            })
          }
        }
      }

      if (instancedAttributes.length > 0) {
        ;(program as any).instancedBindings.push({
          buffer: foundBuffer.unsafePointer,
          strideBytes: layout.strideBytes,
          glStride,
          attributes: instancedAttributes,
        })
      }
    }

    ;(program as any).finish()
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, null)
}

const getAllUniforms = (gl: WebGL2RenderingContext, program: WebGLProgram) => {
  const allNames: string[] = []
  const count: number = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
  for (let i = 0; i < count; i++) {
    const name = gl.getActiveUniform(program, i)!['name']
    if (name.startsWith('gl_') || name.startsWith('webgl_gl_')) continue
    if (!name.startsWith('u_')) throw new Error(`Uniform name '${name}' doesn't start with proper prefix`)
    allNames.push(name)
  }
  const mapped = Object.fromEntries(allNames.map(name => [name.substring(2), gl.getUniformLocation(program, name)]))
  return DEBUG ? { ...mapped, names: allNames } : mapped
}

const getAllAttributes = (gl: WebGL2RenderingContext, program: WebGLProgram) => {
  const allNames: string[] = []
  const count: number = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES)
  for (let i = 0; i < count; i++) {
    const name = gl.getActiveAttrib(program, i)!['name']
    if (name.startsWith('gl_')) continue
    if (!name.startsWith('a_')) throw new Error(`Attribute name '${name}' doesn't start with proper prefix`)
    allNames.push(name)
  }
  const mapped = Object.fromEntries(allNames.map(name => [name.substring(2), gl.getAttribLocation(program, name)]))
  return DEBUG ? { ...mapped, names: allNames } : mapped
}

// Props mangling fix: JS allows "$" and leading/double "_", whereas GLSL forbids "$" and "__".
// Replace "_" first, then "$": every "_" in output is preceded by e/r/n (never "_"), and both steps are uniquely reversible.
const makeGlslNameValid = (jsName: string): string => {
  return jsName['replaceAll']('_', 'underscore_')['replaceAll']('$', 'dollar_sign_')
}

function buildShaderSource(
  params: {
    isVertex: boolean
    skipWorldTransform: boolean
    textures: any
    uniforms: Record<string, UniformSpecification>
    textureSamplers: Partial<Record<string, TextureSamplerSpecification>>
    attributes?: Record<string, AttributeSpecification<any>>
    varyings: Record<string, VaryingSpecification>
    mainSource: (variables: any) => string
    utilDeclarations: any
    finalVariable: string | [string, string | undefined]
  },
  nameMappings: Record<string, string>,
) {
  const availableVariables: any = {}
  const parts: string[] = []
  parts.push(
    VersionHeader(),
    PrecisionHeader(),
    GlobalUniformBlockDeclaration(),
    PIConstantHeader(),
    '\n',
    RotationVectorsDeclaration(),
    '\n',
  )

  for (const [n, u] of Object.entries(params.uniforms)) {
    const name = makeGlslNameValid(n)
    parts.push('uniform ', u.type, ' u_', name, ';\n')
    availableVariables[n] = 'u_' + name
    nameMappings[name] = n
  }

  for (const n of Object.keys(params.textureSamplers)) {
    const name = makeGlslNameValid(n)
    const isIntegerTexture = resolveTextureFormat(params.textures[n].spec) === TextureFormat.R8UI
    parts.push('uniform ', isIntegerTexture ? 'usampler2D' : 'sampler2D', ' u_', name, ';\n')
    availableVariables[n] = 'u_' + name
    nameMappings[name] = n
  }

  for (const [n, v] of Object.entries(params.varyings)) {
    const name = makeGlslNameValid(n)
    parts.push(v.flat ? 'flat ' : '', params.isVertex ? 'out ' : 'in ', v.type, ' v_', name, ';\n')
    availableVariables[n] = 'v_' + name
    nameMappings[name] = n
  }

  for (const [n, a] of Object.entries(params.attributes ?? {})) {
    const name = makeGlslNameValid(n)
    parts.push('in ', getGlName(a.count, a.type), ' a_', name, ';\n')
    availableVariables[n] = 'a_' + name
    nameMappings[name] = n
  }

  const handler = {
    get(target: any, property: any, receiver: any) {
      const value = Reflect.get(target, property, receiver)
      if (!value) {
        console.error(target, property)
        throw `Attempt to read "${String(property)}" in ${
          params.isVertex ? 'vertex' : 'fragment'
        } shader, but not existing!`
      }
      return value
    },
  }

  const safeAvailableVariables = new Proxy(availableVariables, handler)

  if (!params.isVertex) {
    parts.push('layout(location=0) out vec4 finalFinalColor;\n')
    if (typeof params.finalVariable !== 'string' && params.finalVariable[1]) {
      parts.push('layout(location=1) out uint finalFinalEntityId;\n')
    }
  }

  if (typeof params.utilDeclarations === 'string') {
    parts.push(params.utilDeclarations)
  } else if (params.utilDeclarations) {
    parts.push(params.utilDeclarations(safeAvailableVariables))
  }

  parts.push('void main() {\n', params.mainSource(safeAvailableVariables))
  if (params.isVertex) {
    if (params.skipWorldTransform) {
      parts.push('gl_Position = vec4(', params.finalVariable.toString(), ', 1);\ngl_PointSize = 10.0;\n}\n')
    } else {
      parts.push(
        'gl_Position = u_combinedMatrix * vec4(',
        params.finalVariable.toString(),
        ', 1);\ngl_PointSize = 10.0;\n}\n',
      )
    }
  } else {
    if (typeof params.finalVariable === 'string') parts.push('finalFinalColor = vec4(', params.finalVariable, ');\n}\n')
    else {
      // parts.push(
      //   'finalFinalColor = gl_FrontFacing ? vec4(',
      //   params.finalVariable[0],
      //   ') : vec4(sin(',
      //   RenderTimeUniform,
      //   ' * 10.0) / 2.0 + 0.5,0,0,1);\n',
      // )
      parts.push('finalFinalColor = vec4(', params.finalVariable[0], ');\n')
      if (params.finalVariable[1]) {
        parts.push('finalFinalEntityId = uint(', params.finalVariable[1], ');\n')
      }
      parts.push('}\n')
    }
  }

  return parts.join('')
}

const printShaderSourceWithLines = (isError: boolean, gl: WebGL2RenderingContext, shader: WebGLShader) => {
  const source = gl
    .getShaderSource(shader)
    ?.['split']('\n')
    ?.map((content, index) => (index + 1).toString()['padStart'](3, '0') + `:  ` + content)
    ?.join('\n')

  console[isError ? 'error' : 'warn'](source)
}

const isCompilationOk = (
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  vs: WebGLShader,
  fs: WebGLShader,
): boolean => {
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return true

  const vsStatus = gl.getShaderInfoLog(vs)
  const fsStatus = gl.getShaderInfoLog(fs)

  const errorText = `Linking error: ${gl.getProgramInfoLog(program)}\nvs: ${vsStatus || 'OK'}\nfs: ${fsStatus || 'OK'}`

  console['groupCollapsed'](errorText)

  printShaderSourceWithLines(!!vsStatus, gl, vs)
  printShaderSourceWithLines(!!fsStatus, gl, fs)

  console['groupEnd']()
  return false
}

function createPrograms<S extends AnySpec<S>>(
  gl: WebGL2RenderingContext,
  s: S,
  textures: any,
  buffers: any,
  globalDrawingContext: DrawingContext,
) {
  return Object.fromEntries(
    Object.entries(s.programs ?? {}).map(entry => {
      const description = entry[1]! as AnySpec<S>['programs'][keyof AnySpec<S>['programs']]
      const nameMappings: Record<string, string> = {}

      const vertexSource = buildShaderSource(
        {
          uniforms: description.uniforms ?? {},
          textures: textures,
          textureSamplers: description.textureSamplers ?? {},
          attributes: description.attributes ?? {},
          varyings: description.varyings ?? {},
          isVertex: true,
          skipWorldTransform: description.skipWorldTransform ?? false,
          finalVariable: description.vertexFinalPosition,
          utilDeclarations: description.utilDeclarations,
          mainSource: description.vertexMain,
        },
        nameMappings,
      )

      const fragmentSource = buildShaderSource(
        {
          uniforms: description.uniforms ?? {},
          textures: textures,
          textureSamplers: description.textureSamplers ?? {},
          varyings: description.varyings ?? {},
          isVertex: false,
          skipWorldTransform: description.skipWorldTransform ?? false,
          finalVariable: [description.fragmentFinalColor, description.fragmentEntityId],
          utilDeclarations: description.utilDeclarations,
          mainSource: description.fragmentMain,
        },
        nameMappings,
      )

      const vertexShader = gl.createShader(gl.VERTEX_SHADER)!
      gl.shaderSource(vertexShader, vertexSource)
      gl.compileShader(vertexShader)

      const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER)!
      gl.shaderSource(fragmentShader, fragmentSource)
      gl.compileShader(fragmentShader)

      const program = gl.createProgram()!
      gl.attachShader(program, vertexShader)
      gl.attachShader(program, fragmentShader)
      gl.linkProgram(program)

      if (!isCompilationOk(gl, program, vertexShader, fragmentShader)) {
        throw new Error('Compilation failed')
      }

      const applyNameMapping = (obj: any) => {
        // to fix props mangling in prod if jsName contains "_" or "$"
        return Object.fromEntries(Object.entries(obj).map(([k, v]) => [nameMappings[k], v]))
      }

      const attributes = applyNameMapping(getAllAttributes(gl, program))
      const uniforms = applyNameMapping(getAllUniforms(gl, program))

      gl.useProgram(program)
      for (const jsName of Object.keys(description.textureSamplers ?? {})) {
        const glslName = makeGlslNameValid(jsName)
        const location = uniforms[glslName]
        if (!location) {
          console.warn('texture', jsName, 'or', glslName, 'is declared, but not used')
          continue
        }
        const bindingPoint = (textures[jsName]?.spec as TextureSpecification)?.textureSlot
        if (bindingPoint == null) throw new Error()
        gl.uniform1i(location, bindingPoint)
      }
      gl.useProgram(null)

      let elementsBuffer: WebGLBuffer | null = null
      if (description.drawElements) {
        const [bufferName, ...rest] = Object.keys(description.drawElements)
        if (!bufferName || rest.length) throw new Error()
        elementsBuffer = buffers[bufferName]?.unsafePointer
        if (!elementsBuffer) throw new Error(`Elements buffer ${bufferName} not found`)
      }

      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elementsBuffer)
      gl.bindVertexArray(null)

      const drawingObject = Object.fromEntries(
        Object.entries(globalDrawingContext).map(([name, func]) => {
          return [
            name,
            (...args: any[]) => {
              gl.useProgram(program)
              gl.bindVertexArray(vao)
              func(...args)
              gl.useProgram(null)
              gl.bindVertexArray(null)
            },
          ]
        }),
      )

      const instancedBindings: InstancedBufferBinding[] = []
      let hasNonZeroBaseInstance = false

      // Core WebGL2 has no baseInstance, so shift instanced attribute byte offsets per draw and reset on finish().
      const applyInstancedBaseOffset = (baseInstance: number): void => {
        for (const binding of instancedBindings) {
          const baseByteOffset = baseInstance * binding.strideBytes
          gl.bindBuffer(gl.ARRAY_BUFFER, binding.buffer)
          for (const attr of binding.attributes) {
            const byteOffset = baseByteOffset + attr.byteOffset
            if (attr.isInteger) {
              gl.vertexAttribIPointer(attr.index, attr.count, attr.glType, binding.glStride, byteOffset)
            } else {
              gl.vertexAttribPointer(attr.index, attr.count, attr.glType, attr.normalize, binding.glStride, byteOffset)
            }
          }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, null)
      }

      let isUsing = false
      const use = () => {
        if (isUsing) throw new Error(`Called use() on ${entry[0]} program, but finish() was not called before`)
        isUsing = true
        gl.useProgram(program)
        gl.bindVertexArray(vao)
      }
      const finish = () => {
        if (hasNonZeroBaseInstance) {
          applyInstancedBaseOffset(0)
          hasNonZeroBaseInstance = false
        }
        isUsing = false
        gl.useProgram(null)
        gl.bindVertexArray(null)
      }
      return [
        entry[0],
        {
          unsafePointer: program,
          attributes,
          uniforms,
          spec: description,
          instancedBindings,
          use,
          finish,
          drawArraysInstancedRange(
            firstVertexIndex: number,
            vertexCount: number,
            baseInstance: number,
            instanceCount: number,
          ) {
            const manageBindings = !isUsing
            if (manageBindings) use()
            applyInstancedBaseOffset(baseInstance)
            hasNonZeroBaseInstance = baseInstance !== 0
            gl.drawArraysInstanced(gl.TRIANGLES, firstVertexIndex, vertexCount, instanceCount)
            if (manageBindings) finish()
          },
          unsafeUniformLocations: uniforms,
          ...drawingObject,
        },
      ]
    }),
  ) as any satisfies Implementation<S>['programs']
}

function createBuffers<S extends AnySpec<S>>(gl: WebGL2RenderingContext, s: S) {
  return Object.fromEntries(
    Object.entries(s.buffers ?? {}).map(entry => {
      const description = entry[1]! as AnySpec<S>['buffers'][keyof AnySpec<S>['buffers']]
      const glBuffer = gl.createBuffer()

      const target = description.element === true ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER
      const usage = description.dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW

      let bufferObject
      if (description.usesTicketBasedAllocations)
        bufferObject = createTicketAllocatedBuffer(gl, glBuffer, target, usage, description.initialBytesCapacity)
      else {
        if (description.initialBytesCapacity !== undefined) {
          gl.bindBuffer(target, glBuffer)
          gl.bufferData(target, description.initialBytesCapacity, usage)
          gl.bindBuffer(target, null)
        }

        bufferObject = {
          setSize: (bytes: number) => {
            gl.bindBuffer(target, glBuffer)
            gl.bufferData(target, bytes, usage)
            gl.bindBuffer(target, null)
          },
          setPartialContent: (value: TypedArray, destinationByteOffset: number) => {
            gl.bindBuffer(target, glBuffer)
            gl.bufferSubData(target, destinationByteOffset, value)
            gl.bindBuffer(target, null)
          },
          setContent: (value: TypedArray) => {
            gl.bindBuffer(target, glBuffer)
            gl.bufferData(target, value, usage)
            gl.bindBuffer(target, null)
          },
        }
      }

      return [
        entry[0],
        {
          unsafePointer: glBuffer,
          spec: description,
          layout: { strideBytes: 0, byteOffsets: {}, elementOffsets: {} },
          ...bufferObject,
        },
      ]
    }),
  ) as any satisfies Implementation<S>['buffers']
}

function createTextures<S extends AnySpec<S>>(gl: WebGL2RenderingContext, s: S) {
  return Object.fromEntries(
    Object.entries(s.textures ?? {}).map(entry => {
      const description = entry[1]! as AnySpec<S>['textures'][keyof AnySpec<S>['textures']]
      if (description.external) {
        const failExternalWrite = () => {
          throw new Error(`Texture '${String(entry[0])}' is external and managed centrally.`)
        }
        return [
          entry[0],
          {
            unsafePointer: null,
            spec: description,
            setContentSquare: failExternalWrite,
            setContent2D: failExternalWrite,
            setPartialContent2D: failExternalWrite,
            setSize: failExternalWrite,
          },
        ]
      }
      const glTexture = gl.createTexture()

      const target = gl.TEXTURE_2D
      const glSlot = gl.TEXTURE0 + description.textureSlot

      const filter = description.linearFiltering ? gl.LINEAR : gl.NEAREST
      gl.activeTexture(glSlot)
      gl.bindTexture(target, glTexture)
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter)
      if (description.clampToEdge) {
        gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      }

      // creating texture or setting content leaves this texture bound to this slot
      // this is intended behavior as we use only single texture per slot

      const resolvedFormat = resolveTextureFormat(description)
      const internalFormat =
        resolvedFormat === TextureFormat.RGBA16F
          ? gl.RGBA16F
          : resolvedFormat === TextureFormat.R32F
            ? gl.R32F
            : gl.R8UI
      const format =
        resolvedFormat === TextureFormat.RGBA16F
          ? gl.RGBA
          : resolvedFormat === TextureFormat.R32F
            ? gl.RED
            : gl.RED_INTEGER
      const type = resolvedFormat === TextureFormat.R8UI ? gl.UNSIGNED_BYTE : gl.FLOAT

      return [
        entry[0],
        {
          unsafePointer: glTexture,
          spec: description,
          setContentSquare: (value: TypedArray, sizeInOneDimension: number) => {
            gl.activeTexture(glSlot)
            gl.bindTexture(target, glTexture)
            gl.texImage2D(target, 0, internalFormat, sizeInOneDimension, sizeInOneDimension, 0, format, type, value)
          },
          setContent2D: (value: TypedArray, width: number, height: number) => {
            gl.activeTexture(glSlot)
            gl.bindTexture(target, glTexture)
            gl.texImage2D(target, 0, internalFormat, width, height, 0, format, type, value)
          },
          setPartialContent2D: (
            value: TypedArray,
            destinationX: number,
            destinationY: number,
            width: number,
            height: number,
          ) => {
            gl.activeTexture(glSlot)
            gl.bindTexture(target, glTexture)
            gl.texSubImage2D(target, 0, destinationX, destinationY, width, height, format, type, value)
          },
          setSize: (width: number, height: number) => {
            gl.activeTexture(glSlot)
            gl.bindTexture(target, glTexture)
            gl.texImage2D(target, 0, internalFormat, width, height, 0, format, type, null)
          },
        },
      ]
    }),
  ) as any satisfies Implementation<S>['textures']
}
