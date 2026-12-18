import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { finalRoom } from './src/final1';
import { UserError, validateImage } from './src/vision/images';
import { GeminiVision, type Species } from './src/vision/vision';
import { photoCoat } from './src/vision/photo-coat';
import { buildMobileRoom } from './web/mobile-room';

export async function generate(
  species: Species, upload: Buffer, project: string,
  vision: Pick<GeminiVision, 'analyze'>, sign: boolean
) {
  if (species !== 'cat' && species !== 'dog') throw new UserError('Invalid species');
  const image = await validateImage(upload);
  const analysis = await vision.analyze(image, { view: 'front', species });
  if (!analysis.riveDesign) throw new UserError('No usable appearance', 422);
  const design = await photoCoat(analysis.riveDesign, image, species, analysis.summary);
  const template = finalRoom(species);
  const source = await readFile(path.join(template.source, 'scene.rml'), 'utf8');
  return buildMobileRoom(process.env.RIVE_BIN || 'rive', template.source, project,
    async () => template.author(source, design, 1).rml, species, sign, false);
}
