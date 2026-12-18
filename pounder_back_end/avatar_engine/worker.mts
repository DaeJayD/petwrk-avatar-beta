import { generate } from './generate.mts';
import { GeminiVision, type Species } from './src/vision/vision';
import { UserError } from './src/vision/images';
import { RoomSigningLimit } from './web/mobile-room';

const [, , species, project] = process.argv;
try {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const photo = Buffer.concat(chunks);
  const vision = new GeminiVision();
  await generate(species as Species, photo, project, vision, true);
} catch (err) {
  // Never emit provider responses, keys, or image bytes to server logs.
  process.exitCode = err instanceof RoomSigningLimit ? 3 :
    err instanceof UserError && err.status < 500 ? 2 :
    err instanceof UserError ? 4 : 5;
}
