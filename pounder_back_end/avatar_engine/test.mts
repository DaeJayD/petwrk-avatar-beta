import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { generate } from './generate.mts';
import { fixtures } from './src/fixtures';
import { catFixture } from './src/cat-fixture';
import type { PhotoAnalysis } from './src/vision/vision';

for (const species of ['dog', 'cat'] as const) {
  test(species + ' photo to native v33 room with stubbed analysis', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'petwrk-test-'));
    try {
      const image = await sharp({create:{width:512,height:512,channels:3,background:'#957c64'}}).jpeg().toBuffer();
      const baseline = species === 'cat' ? catFixture.baseline : fixtures['folded-ear-front'].baseline;
      const scene = await generate(species, image, dir, {
        async analyze(bytes, input) {
          assert.equal(input?.species, species);
          assert.equal((await sharp(bytes).metadata()).format, 'png');
          return {riveDesign:baseline,summary:''} as PhotoAnalysis;
        }
      }, false);
      const xml = await readFile(scene,'utf8');
      for (const binding of ['Pets Room interactions','bondPoints','careSnapshot','welcomeVisit','furnishingRequest'])
        assert.ok(xml.includes(binding), binding);
      assert.ok((await readFile(path.join(dir,'verify.log'),'utf8')).length);
    } finally {
      await rm(dir,{recursive:true,force:true});
    }
  });
}
