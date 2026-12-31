import type { StyleId } from "../engine/types.ts";
import { blocks } from "./blocks.ts";
import type { Style } from "./common.ts";
import { comic } from "./comic.ts";
import { cutout } from "./cutout.ts";
import { doodle } from "./doodle.ts";
import { laser } from "./laser.ts";
import { neon } from "./neon.ts";
import { petals } from "./petals.ts";
import { pixel } from "./pixel.ts";
import { pulse } from "./pulse.ts";
import { rain } from "./rain.ts";
import { stardust } from "./stardust.ts";
import { story } from "./story.ts";
import { torn } from "./torn.ts";
import { tower } from "./tower.ts";
import { tunnel } from "./tunnel.ts";

export const STYLES: Record<StyleId, Style> = { blocks, doodle, tower, tunnel, cutout, rain, laser, torn, neon, petals, pixel, story, stardust, comic, pulse };
