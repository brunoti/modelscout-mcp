import { source as printables } from "./printables.ts"
import { source as makerworld } from "./makerworld.ts"
import { source as thingiverse } from "./thingiverse.ts"
import { source as sketchfab } from "./sketchfab.ts"
import { source as polyhaven } from "./polyhaven.ts"
import { source as myminifactory } from "./myminifactory.ts"
import { source as pinshape } from "./pinshape.ts"
import { source as polyPizza } from "./poly-pizza.ts"
import { source as creality } from "./creality-cloud.ts"
import { source as cubebrush } from "./cubebrush.ts"
import { source as threeDExport } from "./3dexport.ts"
import { source as threeDSky } from "./3dsky.ts"
import type { Source } from "../types.ts"

export const sources: ReadonlyArray<Source> = [
  printables,
  makerworld,
  thingiverse,
  sketchfab,
  polyhaven,
  myminifactory,
  pinshape,
  polyPizza,
  creality,
  cubebrush,
  threeDExport,
  threeDSky,
]

export const findSource = (id: string): Source | undefined =>
  sources.find((candidate) => candidate.info.id === id)
